// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

/// Everything the page may ask for. Commands that are not in this list do not exist for it.
const COMMANDS: &[&str] = &[
    "start",
    "report",
    "take_pending",
    "last_project",
    "open_project",
    "save_project",
    "begin_export",
    "write_export",
    "open_link",
    "closing",
];

fn main() {
    let commands = tauri_build::AppManifest::new().commands(COMMANDS);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands))
        .expect("the settings in src-tauri are wrong");
}
