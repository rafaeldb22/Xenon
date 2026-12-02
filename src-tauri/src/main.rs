#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

mod agenda;
mod priorities;
mod habits;
mod goals;
mod finance;
mod health;
mod wellbeing;
mod updates;
mod journal;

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
    let builder = tauri::Builder::default();
    #[cfg(target_os = "windows")]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .setup(|app| {
            let path = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&path)?;
            let mut connection = Connection::open(path.join("xenon.sqlite3"))?;
            connection.pragma_update(None, "foreign_keys", true)?;
            let migration = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
            let version: u32 = migration.pragma_query_value(None, "user_version", |row| row.get(0))?;
            if version > 18 {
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
            if version < 7 {
                migration.execute_batch(include_str!("../migrations/0007_milestones.sql"))?;
            }
            if version < 8 {
                migration.execute_batch(include_str!("../migrations/0008_finance.sql"))?;
            }
            if version < 9 {
                migration.execute_batch(include_str!("../migrations/0009_finance_csv.sql"))?;
            }
            if version < 10 {
                migration.execute_batch(include_str!("../migrations/0010_category_budgets.sql"))?;
            }
            if version < 11 {
                migration.execute_batch(include_str!("../migrations/0011_category_rules.sql"))?;
            }
            if version < 12 {
                migration.execute_batch(include_str!("../migrations/0012_recurring.sql"))?;
            }
            if version < 13 {
                migration.execute_batch(include_str!("../migrations/0013_health.sql"))?;
            }
            if version < 14 {
                migration.execute_batch(include_str!("../migrations/0014_wellbeing.sql"))?;
            }
            if version < 15 {
                migration.execute_batch(include_str!("../migrations/0015_reading.sql"))?;
            }
            if version < 16 {
                migration.execute_batch(include_str!("../migrations/0016_csv_mappings.sql"))?;
            }
            if version < 17 {
                migration.execute_batch(include_str!("../migrations/0017_workout_source.sql"))?;
            }
            if version < 18 {
                migration.execute_batch(include_str!("../migrations/0018_journal.sql"))?;
            }
            migration.commit()?;
            app.manage(Database(Mutex::new(connection)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![read_settings, save_settings, agenda::list_events, agenda::save_event, agenda::delete_event, agenda::import_events, priorities::read_priorities, priorities::save_priorities, habits::read_habits, habits::save_habit, habits::set_habit_entry, goals::read_goals, goals::save_goal, goals::record_goal_progress, goals::set_goal_milestone, finance::read_finance_month, finance::save_finance_movement, finance::delete_finance_movement, finance::set_finance_budget, finance::finance_existing_imports, finance::import_finance_rows, finance::latest_finance_import, finance::undo_finance_import, finance::set_finance_category_budget, finance::read_finance_rules, finance::save_finance_rule, finance::read_finance_recurring, finance::save_finance_recurring, health::read_health, health::save_health_day, health::adjust_health_water, health::save_health_preferences, wellbeing::read_workouts, wellbeing::save_workout, wellbeing::delete_workout, wellbeing::read_moods, wellbeing::save_mood, wellbeing::delete_mood, wellbeing::import_workout_plan, updates::signed_update_configured, updates::open_xenon_release, updates::install_signed_update, journal::list_journal, journal::read_journal, journal::save_journal, journal::delete_journal, finance::read_finance_csv_mapping, finance::save_finance_csv_mapping])
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar Xenon");
}
