#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod agenda;
mod priorities;
mod habits;
mod goals;

use rusqlite::{Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::{Manager, State};

struct Database(Mutex<Connection>);

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Settings {
    name: String,
    theme: Theme,
    accent: String,
    sidebar_collapsed: bool,
    assistant_visible: bool,
    setup_done: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Theme {
    Dark,
    Light,
    Warm,
    System,
    Custom,
}

#[tauri::command]
fn read_settings(database: State<'_, Database>) -> Result<Option<String>, &'static str> {
    let connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    connection
        .query_row("SELECT value FROM settings WHERE id = 1", [], |row| row.get(0))
        .optional()
        .map_err(|_| "No se pudo leer la configuración")
}

#[tauri::command]
fn save_settings(database: State<'_, Database>, settings: Settings) -> Result<(), &'static str> {
    let accent = settings.accent.as_bytes();
    if settings.name.encode_utf16().count() > 80
        || accent.len() != 7
        || accent[0] != b'#'
        || !accent[1..].iter().all(u8::is_ascii_hexdigit)
    {
        return Err("Configuración no válida");
    }
    let value = serde_json::to_string(&settings).map_err(|_| "Configuración no válida")?;
    let connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    connection
        .execute(
            "INSERT INTO settings (id, value) VALUES (1, ?1)
             ON CONFLICT(id) DO UPDATE SET value = excluded.value",
            [value],
        )
        .map_err(|_| "No se pudo guardar la configuración")?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let path = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&path)?;
            let mut connection = Connection::open(path.join("xenon.sqlite3"))?;
            connection.pragma_update(None, "foreign_keys", true)?;
            let migration = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            let version: u32 = migration.pragma_query_value(None, "user_version", |row| row.get(0))?;
            if version > 6 {
                return Err(std::io::Error::other("Versión de base de datos no compatible").into());
            }
            if version == 0 {
                migration.execute_batch(include_str!("../migrations/0001_settings.sql"))?;
            }
            if version < 2 {
                migration.execute_batch(include_str!("../migrations/0002_agenda.sql"))?;
            }
            if version < 3 {
                migration.execute_batch(include_str!("../migrations/0003_agenda_exchange.sql"))?;
            }
            if version < 4 {
                migration.execute_batch(include_str!("../migrations/0004_priorities.sql"))?;
            }
            if version < 5 {
                migration.execute_batch(include_str!("../migrations/0005_habits.sql"))?;
            }
            if version < 6 {
                migration.execute_batch(include_str!("../migrations/0006_goals.sql"))?;
            }
            migration.commit()?;
            app.manage(Database(Mutex::new(connection)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![read_settings, save_settings, agenda::list_events, agenda::save_event, agenda::delete_event, agenda::import_events, priorities::read_priorities, priorities::save_priorities, habits::read_habits, habits::save_habit, habits::set_habit_entry, goals::read_goals, goals::save_goal, goals::record_goal_progress])
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar Xenon");
}
