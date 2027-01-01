// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

//! The desktop program: a window around the editor. The page asks for files through the commands
//! below and never names a path itself; paths come from the dialogs of Windows, from a double-click
//! on a file, or from an earlier one of those.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::ipc::{Channel, InvokeBody, Request};
use tauri::webview::{NewWindowResponse, WebviewWindow, WebviewWindowBuilder};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, State, Url, WindowEvent};
use tauri_plugin_window_state::StateFlags;

use files::{Kind, MAX_EXPORT, MAX_PROJECT, Trouble};

const WINDOW: &str = "main";
/// How long the page may take to react when the window should close.
const PATIENCE: Duration = Duration::from_millis(2500);
/// The window is shown when the page is ready, or after this time at the latest.
const LATEST_SHOW: Duration = Duration::from_secs(8);

/// What the program tells the page.
#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
enum News {
    /// A project waits in `take_pending`.
    Open,
    /// The user wants to close the window.
    Close,
}

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Lang {
    De,
    #[default]
    En,
}

impl Lang {
    fn pick(self, de: &'static str, en: &'static str) -> &'static str {
        match self {
            Self::De => de,
            Self::En => en,
        }
    }
}

struct Export {
    kind: Kind,
    path: PathBuf,
    materials: Option<PathBuf>,
}

/// Files the user has chosen. The page only knows their numbers.
#[derive(Default)]
struct Known {
    last: u32,
    paths: HashMap<u32, PathBuf>,
}

const IDLE: u8 = 0;
const ASKED: u8 = 1;
const HEARD: u8 = 2;

#[derive(Default)]
struct Desk {
    page: Mutex<Option<Channel<News>>>,
    known: Mutex<Known>,
    /// The file the project on screen belongs to.
    current: Mutex<Option<u32>>,
    /// What was double-clicked and not opened yet, the latest last.
    pending: Mutex<Vec<PathBuf>>,
    export: Mutex<Option<Export>>,
    lang: Mutex<Lang>,
    changed: AtomicBool,
    closing: AtomicU8,
    dialog: AtomicBool,
}

fn lock<T>(value: &Mutex<T>) -> MutexGuard<'_, T> {
    value.lock().unwrap_or_else(|e| e.into_inner())
}

impl Desk {
    fn tell(&self, news: News) -> bool {
        lock(&self.page)
            .as_ref()
            .is_some_and(|page| page.send(news).is_ok())
    }

    fn know(&self, path: PathBuf) -> u32 {
        let mut known = lock(&self.known);
        if let Some((number, _)) = known.paths.iter().find(|(_, p)| **p == path) {
            return *number;
        }
        known.last += 1;
        let number = known.last;
        known.paths.insert(number, path);
        number
    }

    /// Only one dialog at a time.
    fn dialog(&self) -> Result<Open<'_>, Trouble> {
        if self.dialog.swap(true, Ordering::SeqCst) {
            return Err(Trouble::Busy);
        }
        Ok(Open(&self.dialog))
    }
}

struct Open<'a>(&'a AtomicBool);

impl Drop for Open<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

// -------------------------------------------------------------------------------------------------
// Files

#[derive(Serialize)]
struct Opened {
    file: u32,
    name: String,
    text: String,
    /// Tells whether the file was changed elsewhere before it is saved again.
    stamp: String,
    /// Names of files that were double-clicked at the same time. Only one can be shown.
    missed: Vec<String>,
}

#[derive(Serialize)]
struct Saved {
    file: u32,
    name: String,
    stamp: String,
}

#[derive(Serialize)]
struct Begun {
    name: String,
    materials: Option<String>,
}

fn name_of(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}

/// Where the program remembers which project was used last.
fn memory(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("last-project.txt"))
}

fn remember(app: &AppHandle, path: &Path) {
    // Nothing is lost if this does not work: the next start then does not know the file.
    if let (Some(memory), Some(path)) = (memory(app), path.to_str()) {
        let _ = memory.parent().map(fs::create_dir_all);
        let _ = files::write_whole(&memory, path.as_bytes());
    }
}

fn open(desk: &Desk, path: PathBuf) -> Result<Opened, Trouble> {
    let (text, stamp) = files::read_project(&path)?;
    let name = name_of(&path);
    let file = desk.know(path);
    Ok(Opened {
        file,
        name,
        text,
        stamp,
        missed: Vec::new(),
    })
}

/// Ask where a file should go. The question comes again if the ending had to be added, because
/// another file with that name might exist.
fn ask_where(window: &WebviewWindow, desk: &Desk, kind: Kind, name: &str) -> Option<PathBuf> {
    let lang = *lock(&desk.lang);
    let ending = kind.extension();
    let label = match kind {
        Kind::Project => lang.pick("Scallion-Projekt", "Scallion project"),
        Kind::Glb => lang.pick("3D-Modell (GLB)", "3D model (GLB)"),
        Kind::Obj => lang.pick("3D-Modell (OBJ)", "3D model (OBJ)"),
        Kind::Json | Kind::Unread => "JSON",
        Kind::Csv => lang.pick("Tabelle (CSV)", "Table (CSV)"),
        Kind::Kit => lang.pick("Scallion-Bausatz", "Scallion kit"),
    };
    let mut folder: Option<PathBuf> = None;
    let mut name = files::clean_name(name);
    if let Some(full) = files::with_ending(Path::new(&name), ending) {
        name = full.to_string_lossy().into_owned();
    }
    loop {
        let mut dialog = rfd::FileDialog::new()
            .set_parent(window)
            .set_title(lang.pick("Sichern unter", "Save as"))
            .add_filter(label, &[ending])
            .set_file_name(&name);
        if let Some(folder) = &folder {
            dialog = dialog.set_directory(folder);
        }
        let path = dialog.save_file()?;
        match files::with_ending(&path, ending) {
            Some(full) if full.exists() => {
                folder = full.parent().map(Path::to_path_buf);
                name = name_of(&full);
            }
            Some(full) => return Some(full),
            None => return Some(path),
        }
    }
}

/// The project that was double-clicked, if there is one.
#[tauri::command(async)]
fn take_pending(desk: State<'_, Desk>) -> Result<Option<Opened>, Trouble> {
    let mut waiting = std::mem::take(&mut *lock(&desk.pending));
    let Some(path) = waiting.pop() else {
        return Ok(None);
    };
    waiting.retain(|other| *other != path);
    let mut opened = open(&desk, path)?;
    opened.missed = waiting.iter().map(|path| name_of(path)).collect();
    Ok(Some(opened))
}

/// The file that was used last, so that the page can tell whether it still shows the same.
#[tauri::command(async)]
fn last_project(app: AppHandle, desk: State<'_, Desk>) -> Option<Opened> {
    let path = PathBuf::from(fs::read_to_string(memory(&app)?).ok()?);
    open(&desk, path).ok()
}

#[tauri::command(async)]
fn open_project(window: WebviewWindow, desk: State<'_, Desk>) -> Result<Option<Opened>, Trouble> {
    let path = {
        let _dialog = desk.dialog()?;
        let lang = *lock(&desk.lang);
        rfd::FileDialog::new()
            .set_parent(&window)
            .set_title(lang.pick("Projekt öffnen", "Open a project"))
            .add_filter(
                lang.pick("Scallion-Projekt", "Scallion project"),
                &["scallion", "json"],
            )
            .pick_file()
    };
    path.map(|path| open(&desk, path)).transpose()
}

/// Save to the file with the given number, or ask for a place if there is none. With a stamp, the
/// file is only replaced if it still is as it was.
#[tauri::command(async)]
fn save_project(
    window: WebviewWindow,
    desk: State<'_, Desk>,
    file: Option<u32>,
    stamp: Option<String>,
    name: String,
    text: String,
) -> Result<Option<Saved>, Trouble> {
    if text.len() as u64 > MAX_PROJECT {
        return Err(Trouble::TooLarge);
    }
    if !Kind::Project.accepts(text.as_bytes()) {
        return Err(Trouble::NotAProject);
    }
    let known = file.and_then(|n| lock(&desk.known).paths.get(&n).cloned());
    let path = match known {
        Some(path) => {
            if let Some(stamp) = stamp {
                files::check_unchanged(&path, &stamp)?;
            }
            path
        }
        None => {
            let _dialog = desk.dialog()?;
            match ask_where(&window, &desk, Kind::Project, &name) {
                Some(path) => path,
                None => return Ok(None),
            }
        }
    };
    files::write_whole(&path, text.as_bytes())?;
    let name = name_of(&path);
    let file = desk.know(path);
    let stamp = files::stamp(text.as_bytes());
    Ok(Some(Saved { file, name, stamp }))
}

/// Ask where an export should go. The page makes the data afterwards and hands it to `write_export`.
#[tauri::command(async)]
fn begin_export(
    window: WebviewWindow,
    desk: State<'_, Desk>,
    kind: Kind,
    name: String,
) -> Result<Option<Begun>, Trouble> {
    let _dialog = desk.dialog()?;
    let Some(path) = ask_where(&window, &desk, kind, &name) else {
        return Ok(None);
    };
    let materials = (kind == Kind::Obj).then(|| files::materials_path(&path));
    let begun = Begun {
        name: name_of(&path),
        materials: materials.as_deref().map(name_of),
    };
    *lock(&desk.export) = Some(Export {
        kind,
        path,
        materials,
    });
    Ok(Some(begun))
}

/// Write what the page has made to the place the user has chosen, once.
#[tauri::command(async)]
fn write_export(request: Request<'_>, desk: State<'_, Desk>) -> Result<(), Trouble> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err(Trouble::Failed);
    };
    if data.len() > MAX_EXPORT {
        return Err(Trouble::TooLarge);
    }
    let materials = request
        .headers()
        .get("part")
        .is_some_and(|part| part == "materials");
    let path = {
        let mut slot = lock(&desk.export);
        let export = slot.as_mut().ok_or(Trouble::Failed)?;
        let right = if materials {
            files::is_text(data)
        } else {
            export.kind.accepts(data)
        };
        if !right {
            return Err(Trouble::Failed);
        }
        if materials {
            export.materials.take().ok_or(Trouble::Failed)?
        } else {
            // The materials come first, the file itself is the end of the export.
            slot.take().ok_or(Trouble::Failed)?.path
        }
    };
    files::write_whole(&path, data)
}

// -------------------------------------------------------------------------------------------------
// Window

/// The pages that may be opened in the browser of the user. There is no way to open any other.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Link {
    Source,
    Shallot,
}

#[tauri::command(async)]
fn open_link(link: Link) -> Result<(), Trouble> {
    let address = match link {
        Link::Source => "https://github.com/antxnius/shallot-scallion",
        Link::Shallot => "https://github.com/dylanebert/shallot",
    };
    open::that_detached(address).map_err(Trouble::from)
}

/// The page is ready: show the window and return the version of the program.
#[tauri::command]
fn start(
    app: AppHandle,
    window: WebviewWindow,
    desk: State<'_, Desk>,
    news: Channel<News>,
) -> String {
    *lock(&desk.page) = Some(news);
    desk.closing.store(IDLE, Ordering::SeqCst);
    let _ = window.show();
    let _ = window.set_focus();
    app.package_info().version.to_string()
}

/// Keep the title, the language of the dialogs, whether closing would lose something, and which file
/// is on screen, so that the next start finds it again.
#[tauri::command]
fn report(
    window: WebviewWindow,
    desk: State<'_, Desk>,
    name: String,
    changed: bool,
    lang: Lang,
    file: Option<u32>,
) {
    let before = std::mem::replace(&mut *lock(&desk.current), file);
    let path = file.and_then(|n| lock(&desk.known).paths.get(&n).cloned());
    if let Some(path) = path.filter(|_| before != file) {
        remember(window.app_handle(), &path);
    }
    desk.changed.store(changed, Ordering::SeqCst);
    *lock(&desk.lang) = lang;
    let _ = window.set_title(&title(&name, changed));
}

fn title(name: &str, changed: bool) -> String {
    let name: String = name.chars().filter(|c| !c.is_control()).take(80).collect();
    let mark = if changed { "*" } else { "" };
    match name.trim() {
        "" => "Scallion".into(),
        name => format!("{name}{mark} - Scallion"),
    }
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Answer {
    /// The page has understood and may be asking the user.
    Heard,
    Stay,
    Quit,
}

#[tauri::command]
fn closing(window: WebviewWindow, desk: State<'_, Desk>, answer: Answer) {
    match answer {
        Answer::Heard => desk.closing.store(HEARD, Ordering::SeqCst),
        Answer::Stay => desk.closing.store(IDLE, Ordering::SeqCst),
        Answer::Quit => {
            let _ = window.destroy();
        }
    }
}

/// The user wants to close the window. The page decides, because it knows what would be lost.
/// If it does not answer, it hangs, and the user is asked here.
fn wants_to_close(app: &AppHandle) {
    let desk = app.state::<Desk>();
    if desk
        .closing
        .compare_exchange(IDLE, ASKED, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }
    desk.tell(News::Close);
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(PATIENCE);
        let desk = app.state::<Desk>();
        let Some(window) = app.get_webview_window(WINDOW) else {
            return;
        };
        if desk.closing.load(Ordering::SeqCst) != ASKED {
            return;
        }
        // The page also does not answer while it makes the data of a large export.
        if desk.changed.load(Ordering::SeqCst) || lock(&desk.export).is_some() {
            let lang = *lock(&desk.lang);
            let answer = rfd::MessageDialog::new()
                .set_parent(&window)
                .set_level(rfd::MessageLevel::Warning)
                .set_title("Scallion")
                .set_description(lang.pick(
                    "Scallion antwortet gerade nicht. Trotzdem schließen? Was noch in keiner Datei steht, kann dann fehlen, auch ein laufender Export.",
                    "Scallion is not responding right now. Close it anyway? Work that is not in a file yet may be missing then, also a running export.",
                ))
                .set_buttons(rfd::MessageButtons::YesNo)
                .show();
            if answer != rfd::MessageDialogResult::Yes {
                desk.closing.store(IDLE, Ordering::SeqCst);
                return;
            }
        }
        let _ = window.destroy();
    });
}

/// The program was started again: come to the front and open what was double-clicked.
fn started_again(app: &AppHandle, arguments: &[String], folder: &str) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        if window.is_minimized().unwrap_or(false) {
            let _ = window.unminimize();
        }
        let _ = window.set_focus();
    }
    let desk = app.state::<Desk>();
    if let Some(path) = files::project_argument(arguments, Path::new(folder)) {
        lock(&desk.pending).push(path);
        desk.tell(News::Open);
    }
}

/// Only the pages of the program itself may be shown in its window.
fn is_own_page(url: &Url, dev: Option<&Url>) -> bool {
    let own = matches!(url.scheme(), "http" | "https")
        && url.host_str() == Some("tauri.localhost")
        && url.port().is_none();
    own || dev.is_some_and(|dev| dev.origin() == url.origin())
}

/// Where a stretch of the window starts and how long it is, so that it fits between `from` and
/// `from + room`.
fn fit(start: i32, length: u32, from: i32, room: u32) -> (i32, u32) {
    let length = length.min(room);
    let last = from.saturating_add_unsigned(room - length);
    (start.clamp(from, last), length)
}

/// Whether a point lies on the stretch that starts at `from` and is `room` long.
fn holds(point: i32, from: i32, room: u32) -> bool {
    point >= from && point < from.saturating_add_unsigned(room)
}

/// The window comes back as it was left, perhaps on a larger screen that is not there any more. Its
/// title bar and its lower edge have to be in reach.
fn keep_on_screen(window: &WebviewWindow) {
    let screen = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    let (Some(screen), Ok(at), Ok(outer), Ok(inner), Ok(false)) = (
        screen,
        window.outer_position(),
        window.outer_size(),
        window.inner_size(),
        window.is_maximized(),
    ) else {
        return;
    };
    // Windows counts an invisible frame of a few pixels left, right and below as part of the window.
    let frame = outer.width.saturating_sub(inner.width);
    let side = frame / 2;
    // A window may also be spread over several screens.
    let screens = window.available_monitors().unwrap_or_default();
    let seen = |x: i32, y: i32| {
        screens.iter().any(|screen| {
            let area = screen.work_area();
            holds(x, area.position.x, area.size.width)
                && holds(y, area.position.y, area.size.height)
        })
    };
    let edge = |start: i32, length: u32| start.saturating_add_unsigned(length);
    let across = [
        edge(at.x, side),
        edge(at.x, outer.width.saturating_sub(side + 1)),
    ];
    let down = [at.y, edge(at.y, outer.height.saturating_sub(side + 1))];
    if across.iter().all(|x| down.iter().all(|y| seen(*x, *y))) {
        return;
    }
    let area = screen.work_area();
    let left = area.position.x.saturating_sub_unsigned(side);
    let (x, width) = fit(at.x, outer.width, left, area.size.width + 2 * side);
    let (y, height) = fit(at.y, outer.height, area.position.y, area.size.height + side);
    if (width, height) != (outer.width, outer.height) {
        let _ = window.set_size(PhysicalSize::new(
            width.saturating_sub(frame),
            height.saturating_sub(outer.height.saturating_sub(inner.height)),
        ));
    }
    if (x, y) != (at.x, at.y) {
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
}

/// Something went wrong before there was a window that could say so. The language is not known yet.
fn say_no_start(text: &str, buttons: rfd::MessageButtons) -> rfd::MessageDialogResult {
    rfd::MessageDialog::new()
        .set_level(rfd::MessageLevel::Error)
        .set_title("Scallion")
        .set_description(text)
        .set_buttons(buttons)
        .show()
}

/// The page is drawn by WebView2, a part of Windows that is missing on a few computers. The setup
/// file fetches it; the portable program can only say so. Returns whether it is there.
fn has_web_view() -> bool {
    if tauri::webview_version().is_ok() {
        return true;
    }
    let answer = say_no_start(
        "Scallion braucht „WebView2“ von Microsoft, und das fehlt auf diesem Rechner. Soll die Seite von Microsoft geöffnet werden, auf der es das gibt?\n\nScallion needs “WebView2” by Microsoft, which is missing on this computer. Open the page of Microsoft that offers it?",
        rfd::MessageButtons::YesNo,
    );
    if answer == rfd::MessageDialogResult::Yes {
        let _ = open::that_detached("https://developer.microsoft.com/microsoft-edge/webview2/");
    }
    false
}

/// Any other reason why the program cannot start.
fn no_start(error: &dyn std::fmt::Display) -> ! {
    say_no_start(
        &format!("Scallion konnte nicht starten.\nScallion could not start.\n\n{error}"),
        rfd::MessageButtons::Ok,
    );
    std::process::exit(1)
}

fn main() {
    if !has_web_view() {
        std::process::exit(1);
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(
            |app, arguments, folder| {
                started_again(app, &arguments, &folder);
            },
        ))
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .manage(Desk::default())
        .invoke_handler(tauri::generate_handler![
            start,
            report,
            take_pending,
            last_project,
            open_project,
            save_project,
            begin_export,
            write_export,
            open_link,
            closing
        ])
        .setup(|app| {
            let arguments: Vec<String> = std::env::args_os()
                .map(|a| a.to_string_lossy().into_owned())
                .collect();
            let folder = std::env::current_dir().unwrap_or_default();
            lock(&app.state::<Desk>().pending).extend(files::project_argument(&arguments, &folder));

            let dev = app
                .config()
                .build
                .dev_url
                .clone()
                .filter(|_| tauri::is_dev());
            let config = app.config().app.windows[0].clone();
            let window = WebviewWindowBuilder::from_config(app, &config)?
                .on_navigation(move |url| is_own_page(url, dev.as_ref()))
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .on_download(|_, _| false)
                .build()
                // An error returned from here would end the program without a word.
                .unwrap_or_else(|e| no_start(&e));
            keep_on_screen(&window);
            thread::spawn(move || {
                thread::sleep(LATEST_SHOW);
                if !window.is_visible().unwrap_or(true) {
                    let _ = window.show();
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                // Without a page there is nothing to lose.
                if lock(&app.state::<Desk>().page).is_some() {
                    api.prevent_close();
                    wants_to_close(app);
                }
            }
        })
        .run(tauri::generate_context!())
        .unwrap_or_else(|e| no_start(&e));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_own_pages_are_shown() {
        let own = |address: &str| is_own_page(&Url::parse(address).unwrap(), None);
        assert!(own("http://tauri.localhost/index.html"));
        for other in [
            "http://tauri.localhost:8080/",
            "http://tauri.localhost.example.com/",
            "https://example.com/",
            "file:///C:/Windows/win.ini",
            "data:text/html,a",
            "javascript:alert(1)",
            "http://localhost:5190/",
        ] {
            assert!(!own(other), "{other}");
        }
        let dev = Url::parse("http://localhost:5190").unwrap();
        assert!(is_own_page(
            &Url::parse("http://localhost:5190/a").unwrap(),
            Some(&dev)
        ));
    }

    #[test]
    fn the_window_is_kept_on_the_screen() {
        assert_eq!(fit(100, 800, 0, 1920), (100, 800), "fits already");
        assert_eq!(fit(-300, 800, 0, 1920), (0, 800), "too far left");
        assert_eq!(fit(1800, 800, 0, 1920), (1120, 800), "too far right");
        assert_eq!(fit(50, 3000, 0, 1920), (0, 1920), "too large");
        assert_eq!(fit(-2500, 800, -1920, 1920), (-1920, 800), "second screen");
        assert!(holds(0, 0, 1920) && holds(1919, 0, 1920) && holds(-1, -1920, 1920));
        assert!(!holds(1920, 0, 1920) && !holds(-1, 0, 1920));
    }

    #[test]
    fn the_title_shows_the_project() {
        assert_eq!(title("Hof", false), "Hof - Scallion");
        assert_eq!(title("Hof\u{0}\n", true), "Hof* - Scallion");
        assert_eq!(title(" ", true), "Scallion");
        assert!(title(&"x".repeat(1000), false).len() < 100);
    }

    #[test]
    fn the_same_file_keeps_its_number() {
        let desk = Desk::default();
        let a = desk.know("a.scallion".into());
        assert_ne!(a, desk.know("b.scallion".into()));
        assert_eq!(a, desk.know("a.scallion".into()));
    }

    #[test]
    fn only_one_dialog_at_a_time() {
        let desk = Desk::default();
        let first = desk.dialog().ok();
        assert!(first.is_some());
        assert_eq!(desk.dialog().err(), Some(Trouble::Busy));
        drop(first);
        assert!(desk.dialog().is_ok());
    }
}
