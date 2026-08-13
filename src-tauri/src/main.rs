// The `windows_subsystem` attribute stops a console window appearing behind
// the app in release builds on Windows. Debug builds keep it, for logs.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod db;
mod error;
mod model;

use commands::Db;
use std::sync::Mutex;
use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            // App data dir, not the install dir: on Windows the executable
            // lives under Program Files, which is not writable.
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let path = db::db_file(&dir);
            let conn = db::open(&path)?;

            // One dated copy per day, before this session can change anything.
            // Never fatal — an unopenable app is worse than a missing backup.
            if let Err(e) = db::backup_daily(&conn, &path) {
                eprintln!("startup backup failed: {e}");
            }

            app.manage(Db(Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::load_workspace,
            commands::create_client,
            commands::update_client,
            commands::delete_client,
            commands::create_partner,
            commands::update_partner,
            commands::delete_partner,
            commands::create_project,
            commands::update_project,
            commands::delete_project,
            commands::create_commitment,
            commands::update_commitment,
            commands::delete_commitment,
            commands::ensure_client_ledger,
            commands::add_entry,
            commands::update_entry,
            commands::remove_entry,
            commands::reset_workspace,
            commands::import_workspace,
            commands::is_dev,
            commands::db_path,
            commands::backup_database,
        ])
        .run(tauri::generate_context!())
        .expect("failed to start Dioptra");
}
