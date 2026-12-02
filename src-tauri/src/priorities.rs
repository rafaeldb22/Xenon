use crate::Database;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Priority {
    title: String,
    completed: bool,
}

pub(crate) fn day_is_valid(connection: &Connection, day: &str) -> bool {
    day.len() == 10
        && day >= "1970-01-01"
        && day <= "9998-12-31"
        && connection.query_row("SELECT COALESCE(date(?1, '+0 days') = ?1, 0)", [day], |row| row.get::<_, bool>(0))
            .unwrap_or(false)
}

#[tauri::command]
pub fn read_priorities(database: State<'_, Database>, day: String) -> Result<Vec<Priority>, &'static str> {
    let connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    if !day_is_valid(&connection, &day) {
        return Err("Fecha no válida");
    }
    let failure = "No se pudieron leer las prioridades";
    let mut statement = connection
        .prepare("SELECT slot, title, completed FROM daily_priorities WHERE day = ?1 ORDER BY slot")
        .map_err(|_| failure)?;
    let rows = statement.query_map([day], |row| {
        Ok((row.get::<_, i64>(0)?, Priority { title: row.get(1)?, completed: row.get(2)? }))
    }).map_err(|_| failure)?;
    let mut priorities: Vec<_> = (0..3).map(|_| Priority { title: String::new(), completed: false }).collect();
    for row in rows {
        let (slot, priority) = row.map_err(|_| failure)?;
        let target = priorities.get_mut(slot.saturating_sub(1) as usize).ok_or(failure)?;
        *target = priority;
    }
    Ok(priorities)
}

#[tauri::command]
pub fn save_priorities(database: State<'_, Database>, day: String, mut priorities: [Priority; 3]) -> Result<(), &'static str> {
    for priority in &mut priorities {
        priority.title = priority.title.trim().into();
        if priority.title.encode_utf16().count() > 120 || priority.title.contains('\0') {
            return Err("Prioridad no válida");
        }
    }

    let mut connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    if !day_is_valid(&connection, &day) {
        return Err("Fecha no válida");
    }
    let failure = "No se pudieron guardar las prioridades";
    let transaction = connection.transaction().map_err(|_| failure)?;
    transaction.execute("DELETE FROM daily_priorities WHERE day = ?1", [&day]).map_err(|_| failure)?;
    for (index, priority) in priorities.iter().enumerate() {
        if !priority.title.is_empty() {
            transaction.execute(
                "INSERT INTO daily_priorities (day, slot, title, completed) VALUES (?1, ?2, ?3, ?4)",
                params![day, index as i64 + 1, priority.title, priority.completed],
            ).map_err(|_| failure)?;
        }
    }
    transaction.commit().map_err(|_| failure)
}
