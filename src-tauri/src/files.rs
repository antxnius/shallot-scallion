// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

//! Reading and writing files. Nothing in here talks to the page or shows a window.

use std::collections::hash_map::DefaultHasher;
use std::ffi::OsString;
use std::fs::{self, File};
use std::hash::Hasher;
use std::io::{self, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};

/// Largest project file. The page has a tighter limit of its own, counted in characters.
pub const MAX_PROJECT: u64 = 16 * 1024 * 1024;
/// Largest file the page may write in one go. The largest model it can build stays well below.
pub const MAX_EXPORT: usize = 768 * 1024 * 1024;

/// What went wrong, in a form that the page can put into words.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Trouble {
    TooLarge,
    NotAProject,
    NotFound,
    NoAccess,
    DiskFull,
    /// The file is not as it was when it was last read or written here.
    ChangedElsewhere,
    /// Another dialog is still open.
    Busy,
    Failed,
}

impl From<io::Error> for Trouble {
    fn from(e: io::Error) -> Self {
        match e.kind() {
            ErrorKind::NotFound => Self::NotFound,
            ErrorKind::PermissionDenied | ErrorKind::ReadOnlyFilesystem => Self::NoAccess,
            ErrorKind::StorageFull | ErrorKind::QuotaExceeded => Self::DiskFull,
            // 32 and 33: another program holds the file open.
            _ if matches!(e.raw_os_error(), Some(32 | 33)) => Self::NoAccess,
            _ => Self::Failed,
        }
    }
}

/// The kinds of files that Scallion writes.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    Project,
    Glb,
    Obj,
    Json,
    Csv,
    Kit,
    /// Stored work that could not be read. It is kept as it is, broken or not.
    Unread,
}

impl Kind {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Project => "scallion",
            Self::Glb => "glb",
            Self::Obj => "obj",
            Self::Json | Self::Kit | Self::Unread => "json",
            Self::Csv => "csv",
        }
    }

    /// Whether the data is what it claims to be.
    pub fn accepts(self, data: &[u8]) -> bool {
        match self {
            Self::Project => is_project(data),
            Self::Glb => {
                data.len() >= 12
                    && data.starts_with(b"glTF")
                    && data[8..12] == (data.len() as u32).to_le_bytes()
            }
            Self::Obj | Self::Csv => is_text(data),
            Self::Json | Self::Kit => serde_json::from_slice::<serde::de::IgnoredAny>(data).is_ok(),
            Self::Unread => std::str::from_utf8(data).is_ok(),
        }
    }
}

/// Readable text without control characters other than tabs and line ends.
pub fn is_text(data: &[u8]) -> bool {
    std::str::from_utf8(data).is_ok()
        && !data
            .iter()
            .any(|b| *b < 32 && !matches!(b, b'\t' | b'\n' | b'\r'))
}

#[derive(Deserialize)]
struct Head {
    format: String,
}

fn is_project(data: &[u8]) -> bool {
    serde_json::from_slice::<Head>(data).is_ok_and(|head| head.format == "scallion-project")
}

/// A short mark that tells two contents apart. It is only compared while the program runs.
pub fn stamp(data: &[u8]) -> String {
    let mut hasher = DefaultHasher::new();
    hasher.write(data);
    format!("{:016x}", hasher.finish())
}

fn read_whole(path: &Path) -> Result<Vec<u8>, Trouble> {
    let file = File::open(path)?;
    let facts = file.metadata()?;
    if !facts.is_file() {
        return Err(Trouble::NotAProject);
    }
    if facts.len() > MAX_PROJECT {
        return Err(Trouble::TooLarge);
    }
    let mut data = Vec::with_capacity(facts.len() as usize);
    // The file may grow while it is read.
    file.take(MAX_PROJECT + 1).read_to_end(&mut data)?;
    if data.len() as u64 > MAX_PROJECT {
        return Err(Trouble::TooLarge);
    }
    Ok(data)
}

/// Read a project, and the stamp of the file. The page checks everything inside; here it only has
/// to be one, and not a large one.
pub fn read_project(path: &Path) -> Result<(String, String), Trouble> {
    let mut data = read_whole(path)?;
    let stamp = stamp(&data);
    // Some text editors put a mark at the start.
    if data.starts_with(b"\xEF\xBB\xBF") {
        data.drain(..3);
    }
    if !is_project(&data) {
        return Err(Trouble::NotAProject);
    }
    let text = String::from_utf8(data).map_err(|_| Trouble::NotAProject)?;
    Ok((text, stamp))
}

/// Refuse if somebody else has changed the file since it had this stamp. A file that is gone may be
/// written again, and other problems show up when writing.
pub fn check_unchanged(path: &Path, expected: &str) -> Result<(), Trouble> {
    match read_whole(path) {
        Ok(data) if stamp(&data) != expected => Err(Trouble::ChangedElsewhere),
        Err(Trouble::TooLarge | Trouble::NotAProject) => Err(Trouble::ChangedElsewhere),
        _ => Ok(()),
    }
}

/// The path without links, also in very deep folders and for a file that does not exist yet.
fn full_path(path: &Path) -> PathBuf {
    if let Ok(full) = fs::canonicalize(path) {
        return full;
    }
    match (path.parent().map(fs::canonicalize), path.file_name()) {
        (Some(Ok(folder)), Some(name)) => folder.join(name),
        _ => path.to_path_buf(),
    }
}

/// Write a file so that at any moment either the old or the new content is there, never half of it:
/// everything goes into a new file next to it, which then takes the place of the old one.
pub fn write_whole(path: &Path, data: &[u8]) -> Result<(), Trouble> {
    // A link stays a link, and the file it points to is replaced.
    let target = full_path(path);
    match fs::metadata(&target) {
        Ok(facts) if !facts.is_file() || facts.permissions().readonly() => {
            return Err(Trouble::NoAccess);
        }
        _ => {}
    }
    let folder = target.parent().ok_or(Trouble::NotFound)?;
    let mut file = tempfile::Builder::new()
        .prefix(".scallion-")
        .suffix(".tmp")
        .tempfile_in(folder)?;
    file.write_all(data)?;
    file.as_file().sync_all()?;
    // Virus scanners and cloud folders sometimes hold a file for a moment.
    for _ in 0..8 {
        match file.persist(&target) {
            Ok(_) => return Ok(()),
            Err(e) if matches!(e.error.raw_os_error(), Some(5 | 32 | 33)) => {
                file = e.file;
                std::thread::sleep(Duration::from_millis(60));
            }
            Err(e) => return Err(e.error.into()),
        }
    }
    Err(Trouble::NoAccess)
}

/// A suggestion for a file name. It comes from the page, so no part of it may act as a path.
pub fn clean_name(name: &str) -> String {
    let clean: String = name
        .chars()
        .filter(|c| !c.is_control() && !"<>:\"/\\|?*".contains(*c))
        .take(80)
        .collect();
    let clean = clean.trim_matches([' ', '.']);
    let stem = clean.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.ends_with(|c: char| c.is_ascii_digit()));
    if clean.is_empty() || reserved {
        "scallion".into()
    } else {
        clean.into()
    }
}

/// The path with the right ending, if it does not have it yet.
pub fn with_ending(path: &Path, extension: &str) -> Option<PathBuf> {
    if path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case(extension))
    {
        return None;
    }
    let mut name = OsString::from(path);
    name.push(".");
    name.push(extension);
    Some(name.into())
}

/// Where the materials of an .obj file go: next to it, with a name that every program can read.
/// A file that is already there may belong to another model. It is only replaced if the .obj file,
/// which the user agreed to replace, says that these are its materials.
pub fn materials_path(obj: &Path) -> PathBuf {
    let stem: String = obj
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .chars()
        .map(|c| match c {
            'a'..='z' | 'A'..='Z' | '0'..='9' | '-' | '_' => c,
            _ => '-',
        })
        .collect();
    let named = |n: u32| match n {
        1 => format!("{stem}.mtl"),
        _ => format!("{stem}-{n}.mtl"),
    };
    let own = materials_in(obj);
    (1..1000)
        .map(named)
        .find(|name| own.as_ref() == Some(name))
        .map(|name| obj.with_file_name(name))
        .or_else(|| {
            (1..1000)
                .map(|n| obj.with_file_name(named(n)))
                .find(|path| !path.exists())
        })
        .unwrap_or_else(|| obj.with_file_name(named(1000)))
}

/// The name of the materials that an .obj file asks for near its beginning.
fn materials_in(obj: &Path) -> Option<String> {
    let mut start = Vec::new();
    File::open(obj)
        .ok()?
        .take(64 * 1024)
        .read_to_end(&mut start)
        .ok()?;
    String::from_utf8_lossy(&start)
        .lines()
        .find_map(|line| line.strip_prefix("mtllib "))
        .map(|name| name.trim().to_string())
}

/// The project among the arguments of a start, as an absolute path.
pub fn project_argument(arguments: &[String], folder: &Path) -> Option<PathBuf> {
    let path = arguments.iter().skip(1).find(|a| !a.starts_with("--"))?;
    let path = folder.join(path);
    path.extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("scallion") || e.eq_ignore_ascii_case("json"))
        .then_some(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PROJECT: &str =
        r#"{"format":"scallion-project","version":1,"name":"Hof","structures":[]}"#;

    fn folder() -> tempfile::TempDir {
        tempfile::tempdir().unwrap()
    }

    fn names(folder: &Path) -> Vec<String> {
        let mut all: Vec<_> = fs::read_dir(folder)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        all.sort();
        all
    }

    #[test]
    fn a_project_survives_writing_and_reading() {
        let dir = folder();
        let path = dir.path().join("Mein Hof äöü.scallion");
        write_whole(&path, PROJECT.as_bytes()).unwrap();
        assert_eq!(read_project(&path).unwrap().0, PROJECT);
        write_whole(&path, PROJECT.replace("Hof", "Dorf").as_bytes()).unwrap();
        assert!(read_project(&path).unwrap().0.contains("Dorf"));
        // Nothing else is left behind.
        assert_eq!(names(dir.path()), ["Mein Hof äöü.scallion"]);
    }

    #[test]
    fn a_file_with_a_mark_at_the_start_can_be_read() {
        let dir = folder();
        let path = dir.path().join("a.scallion.json");
        fs::write(&path, format!("\u{feff}{PROJECT}")).unwrap();
        assert_eq!(read_project(&path).unwrap().0, PROJECT);
    }

    #[test]
    fn other_files_are_refused() {
        let dir = folder();
        let path = dir.path().join("a.scallion");
        for bad in [
            &b""[..],
            b"[]",
            b"{}",
            b"MZ\x90\x00",
            br#"{"format":"other"}"#,
            br#"{"format":"scallion-project""#,
            b"{\"format\":\"scallion-project\",\"name\":\"\xff\"}",
        ] {
            fs::write(&path, bad).unwrap();
            assert_eq!(read_project(&path), Err(Trouble::NotAProject), "{bad:?}");
        }
        assert_eq!(
            read_project(&dir.path().join("none.scallion")),
            Err(Trouble::NotFound)
        );
        assert!(read_project(dir.path()).is_err());
    }

    #[test]
    fn deeply_nested_lists_do_no_harm() {
        let dir = folder();
        let path = dir.path().join("a.scallion");
        let deep = format!(
            r#"{{"format":"scallion-project","kits":{}{}}}"#,
            "[".repeat(1_000_000),
            "]".repeat(1_000_000)
        );
        fs::write(&path, &deep).unwrap();
        // The page looks inside and refuses what it does not know.
        assert!(read_project(&path).is_ok_and(|(text, _)| text == deep));
    }

    #[test]
    fn a_file_that_is_too_large_is_not_read() {
        let dir = folder();
        let path = dir.path().join("a.scallion");
        File::create(&path)
            .unwrap()
            .set_len(MAX_PROJECT + 1)
            .unwrap();
        assert_eq!(read_project(&path), Err(Trouble::TooLarge));
    }

    #[test]
    fn a_protected_file_stays_as_it_is() {
        let dir = folder();
        let path = dir.path().join("a.scallion");
        fs::write(&path, PROJECT).unwrap();
        let mut rights = fs::metadata(&path).unwrap().permissions();
        rights.set_readonly(true);
        fs::set_permissions(&path, rights.clone()).unwrap();
        assert_eq!(write_whole(&path, b"new"), Err(Trouble::NoAccess));
        assert_eq!(fs::read_to_string(&path).unwrap(), PROJECT);
        assert_eq!(names(dir.path()), ["a.scallion"]);
        #[allow(clippy::permissions_set_readonly_false)]
        rights.set_readonly(false);
        fs::set_permissions(&path, rights).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn a_file_in_use_stays_as_it_is() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = folder();
        let path = dir.path().join("a.scallion");
        fs::write(&path, PROJECT).unwrap();
        // Another program that shares reading only.
        let held = fs::OpenOptions::new()
            .read(true)
            .share_mode(1)
            .open(&path)
            .unwrap();
        assert_eq!(write_whole(&path, b"new"), Err(Trouble::NoAccess));
        drop(held);
        assert_eq!(fs::read_to_string(&path).unwrap(), PROJECT);
        assert_eq!(names(dir.path()), ["a.scallion"]);
    }

    #[test]
    fn a_missing_folder_is_reported() {
        let path = folder().path().join("gone").join("a.scallion");
        assert_eq!(write_whole(&path, b"new"), Err(Trouble::NotFound));
    }

    #[test]
    fn names_cannot_act_as_paths() {
        for (from, to) in [
            ("Mein Hof", "Mein Hof"),
            ("..\\..\\Startup\\a", "Startupa"),
            ("C:/a", "Ca"),
            ("a\0\n.", "a"),
            ("...", "scallion"),
            ("nul.txt", "scallion"),
            ("COM1", "scallion"),
            ("combo", "combo"),
        ] {
            assert_eq!(clean_name(from), to);
        }
        assert_eq!(clean_name(&"ä".repeat(500)).chars().count(), 80);
    }

    #[test]
    fn the_right_ending_is_added() {
        assert_eq!(with_ending(Path::new("a.SCALLION"), "scallion"), None);
        assert_eq!(
            with_ending(Path::new("a.exe"), "glb"),
            Some("a.exe.glb".into())
        );
        assert_eq!(
            with_ending(Path::new("v1.2 Hof"), "scallion"),
            Some("v1.2 Hof.scallion".into())
        );
    }

    #[test]
    fn a_change_from_elsewhere_is_noticed() {
        let dir = folder();
        let path = dir.path().join("a.scallion");
        write_whole(&path, PROJECT.as_bytes()).unwrap();
        let (_, first) = read_project(&path).unwrap();
        assert_eq!(first, stamp(PROJECT.as_bytes()));
        assert_eq!(check_unchanged(&path, &first), Ok(()));
        fs::write(&path, PROJECT.replace("Hof", "Dorf")).unwrap();
        assert_eq!(
            check_unchanged(&path, &first),
            Err(Trouble::ChangedElsewhere)
        );
        // It was put back, or it is gone: nothing of anybody would be lost.
        fs::write(&path, PROJECT).unwrap();
        assert_eq!(check_unchanged(&path, &first), Ok(()));
        fs::remove_file(&path).unwrap();
        assert_eq!(check_unchanged(&path, &first), Ok(()));
    }

    #[test]
    fn a_deleted_file_is_written_again_in_a_very_deep_folder() {
        let dir = folder();
        let mut deep = dir.path().to_path_buf();
        for _ in 0..6 {
            deep.push("a folder with a long name ".repeat(2).trim_end());
        }
        fs::create_dir_all(fs::canonicalize(dir.path()).unwrap().join(&deep)).unwrap();
        let path = deep.join("a.scallion");
        assert!(path.as_os_str().len() > 300);
        for _ in 0..2 {
            write_whole(&path, PROJECT.as_bytes()).unwrap();
            assert_eq!(read_project(&path).unwrap().0, PROJECT);
            fs::remove_file(&path).unwrap();
        }
    }

    #[test]
    fn foreign_materials_are_not_overwritten() {
        let dir = folder();
        let at = |name: &str| dir.path().join(name);
        let obj = at("Mein Hof.obj");
        assert_eq!(materials_path(&obj), at("Mein-Hof.mtl"));
        fs::write(at("Mein-Hof.mtl"), "x").unwrap();
        assert_eq!(materials_path(&obj), at("Mein-Hof-2.mtl"));
        // An .obj that is replaced takes its own materials along, and no others.
        fs::write(&obj, "# scallion\nmtllib Mein-Hof.mtl\r\nv 0 0 0\n").unwrap();
        assert_eq!(materials_path(&obj), at("Mein-Hof.mtl"));
        for other in ["v 0 0 0\n", "mtllib ..\\Mein-Hof.mtl\n", "mtllib a.mtl\n"] {
            fs::write(&obj, other).unwrap();
            assert_eq!(materials_path(&obj), at("Mein-Hof-2.mtl"), "{other}");
        }
    }

    #[test]
    fn exports_must_be_what_they_claim() {
        let mut glb = b"glTF\x02\0\0\0\x0c\0\0\0".to_vec();
        assert!(Kind::Glb.accepts(&glb));
        glb.push(0);
        assert!(!Kind::Glb.accepts(&glb));
        assert!(!Kind::Glb.accepts(b"MZ"));
        assert!(Kind::Csv.accepts("\u{feff}a;b\r\n".as_bytes()));
        assert!(!Kind::Obj.accepts(b"MZ\x90\0"));
        assert!(Kind::Json.accepts(b"[1]"));
        assert!(!Kind::Kit.accepts(b"[1"));
        assert!(!Kind::Project.accepts(b"[1]"));
        // A rescue copy is kept although, or because, it is broken.
        assert!(Kind::Unread.accepts(br#"{"format":"scallion-proj"#));
        assert!(!Kind::Unread.accepts(b"\xff\xfe"));
    }

    #[test]
    fn the_project_is_found_among_the_arguments() {
        let here = Path::new(if cfg!(windows) { "C:\\here" } else { "/here" });
        let find = |all: &[&str]| {
            project_argument(&all.iter().map(|a| a.to_string()).collect::<Vec<_>>(), here)
        };
        assert_eq!(find(&["Scallion.exe"]), None);
        assert_eq!(find(&["a.scallion"]), None);
        assert_eq!(
            find(&["x", "a b.scallion"]),
            Some(here.join("a b.scallion"))
        );
        assert_eq!(find(&["x", "--flag", "a.JSON"]), Some(here.join("a.JSON")));
        assert_eq!(find(&["x", "a.exe"]), None);
    }
}
