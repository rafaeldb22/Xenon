use crate::{priorities::day_is_valid, Database};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;

const READ_ERROR: &str = "No se pudo leer el diario.";
const SAVE_ERROR: &str = "No se pudo guardar la entrada.";

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct JournalEntry {
    day: String,
    title: String,
    body: String,
}

#[derive(Serialize)]
pub struct JournalSummary {
    day: String,
    title: String,
}

fn check_day(connection: &Connection, day: &str) -> Result<(), &'static str> {
    if day_is_valid(connection, day) { Ok(()) } else { Err("Fecha no válida.") }
}

#[tauri::command]
pub fn list_journal(
    database: State<'_, Database>,
    before: Option<String>,
) -> Result<Vec<JournalSummary>, &'static str> {
    let connection = database.0.lock().map_err(|_| READ_ERROR)?;
    if let Some(day) = &before {
        check_day(&connection, day)?;
    }
    let before = before.as_deref().unwrap_or("9999-01-01");
    let mut statement = connection
        .prepare("SELECT day, title FROM journal_entries WHERE day < ?1 ORDER BY day DESC LIMIT 13")
        .map_err(|_| READ_ERROR)?;
    let rows = statement.query_map([before], |row| {
        Ok(JournalSummary { day: row.get(0)?, title: row.get(1)? })
    }).map_err(|_| READ_ERROR)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|_| READ_ERROR)
}

#[tauri::command]
pub fn read_journal(
    database: State<'_, Database>,
    day: String,
) -> Result<Option<JournalEntry>, &'static str> {
    let connection = database.0.lock().map_err(|_| READ_ERROR)?;
    check_day(&connection, &day)?;
    connection.query_row(
        "SELECT day, title, body FROM journal_entries WHERE day = ?1",
        [day],
        |row| Ok(JournalEntry { day: row.get(0)?, title: row.get(1)?, body: row.get(2)? }),
    ).optional().map_err(|_| READ_ERROR)
}

#[tauri::command]
pub fn save_journal(
    database: State<'_, Database>,
    mut entry: JournalEntry,
) -> Result<JournalEntry, &'static str> {
    entry.title = entry.title.trim().into();
    entry.body = entry.body.trim().into();
    if entry.title.encode_utf16().count() > 120 || entry.title.contains(['\n', '\r', '\0'])
        || entry.body.is_empty() || entry.body.encode_utf16().count() > 12000 || entry.body.contains('\0')
    {
        return Err("Escribe una entrada válida de hasta 12.000 caracteres.");
    }

    let connection = database.0.lock().map_err(|_| SAVE_ERROR)?;
    check_day(&connection, &entry.day)?;
    connection.execute(
        "INSERT INTO journal_entries (day, title, body) VALUES (?1, ?2, ?3)
         ON CONFLICT(day) DO UPDATE SET title = excluded.title, body = excluded.body",
        params![entry.day, entry.title, entry.body],
    ).map_err(|_| SAVE_ERROR)?;
    Ok(entry)
}

#[tauri::command]
pub fn delete_journal(database: State<'_, Database>, day: String) -> Result<(), &'static str> {
    let failure = "No se pudo borrar la entrada.";
    let connection = database.0.lock().map_err(|_| failure)?;
    check_day(&connection, &day)?;
    connection.execute("DELETE FROM journal_entries WHERE day = ?1", [day]).map_err(|_| failure)?;
    Ok(())
}
