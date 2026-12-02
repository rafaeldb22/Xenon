use crate::Database;
use rusqlite::{params, Row};
use serde::{Deserialize, Serialize};
use tauri::State;

const MIN: i64 = -86_400_000;
const MAX: i64 = 253_402_300_799_999;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Event {
    id: String,
    title: String,
    start_ms: i64,
    end_ms: i64,
    category: String,
    color: Color,
    location: String,
    description: String,
    cancelled: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Color {
    Violet,
    Green,
    Blue,
    Amber,
}

impl Color {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Violet => "violet",
            Self::Green => "green",
            Self::Blue => "blue",
            Self::Amber => "amber",
        }
    }
}

fn from_row(row: &Row<'_>) -> rusqlite::Result<Event> {
    let color = match row.get_ref(5)?.as_str()? {
        "violet" => Color::Violet,
        "green" => Color::Green,
        "blue" => Color::Blue,
        "amber" => Color::Amber,
        _ => return Err(rusqlite::Error::InvalidQuery),
    };
    Ok(Event {
        id: row.get(0)?,
        title: row.get(1)?,
        start_ms: row.get(2)?,
        end_ms: row.get(3)?,
        category: row.get(4)?,
        color,
        location: row.get(6)?,
        description: row.get(7)?,
        cancelled: row.get(8)?,
    })
}

#[tauri::command]
pub fn list_events(database: State<'_, Database>, start_ms: i64, end_ms: i64) -> Result<Vec<Event>, &'static str> {
    if !valid_interval(start_ms, end_ms) || end_ms - start_ms > 43 * 86_400_000 {
        return Err("Intervalo no válido");
    }
    let connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    let error = "No se pudo leer la agenda";
    let mut statement = connection
        .prepare("SELECT id, title, start_ms, end_ms, category, color, location, description, cancelled
                  FROM agenda_events WHERE start_ms < ?2 AND end_ms > ?1 ORDER BY start_ms, id")
        .map_err(|_| error)?;
    let rows = statement.query_map(params![start_ms, end_ms], from_row).map_err(|_| error)?;
    rows.collect::<Result<_, _>>().map_err(|_| error)
}

fn valid_interval(start: i64, end: i64) -> bool {
    start >= MIN && end <= MAX && end > start
}

pub(crate) fn valid_id(id: &str) -> bool {
    id.len() == 36 && id.bytes().enumerate().all(|(index, byte)| {
        if matches!(index, 8 | 13 | 18 | 23) { byte == b'-' } else { byte.is_ascii_hexdigit() }
    })
}

#[tauri::command]
pub fn save_event(database: State<'_, Database>, mut event: Event, editing: bool) -> Result<(), &'static str> {
    validate_event(&mut event)?;
    let connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    let sql = if editing {
        "UPDATE agenda_events SET title = ?2, start_ms = ?3, end_ms = ?4, category = ?5,
         color = ?6, location = ?7, description = ?8, cancelled = ?9 WHERE id = ?1"
    } else {
        "INSERT INTO agenda_events (id, title, start_ms, end_ms, category, color, location, description, cancelled)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"
    };
    let changed = connection.execute(sql, params![event.id, event.title, event.start_ms, event.end_ms,
        event.category, event.color.as_str(), event.location, event.description, event.cancelled])
        .map_err(|_| "No se pudo guardar el evento")?;
    if changed == 0 { return Err("El evento ya no existe"); }
    Ok(())
}

#[tauri::command]
pub fn delete_event(database: State<'_, Database>, id: String) -> Result<(), &'static str> {
    if !valid_id(&id) { return Err("Evento no válido"); }
    let connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    connection.execute("DELETE FROM agenda_events WHERE id = ?1", [id])
        .map_err(|_| "No se pudo borrar el evento")?;
    Ok(())
}

fn validate_event(event: &mut Event) -> Result<(), &'static str> {
    event.title = event.title.trim().into();
    if !valid_id(&event.id)
        || !valid_interval(event.start_ms, event.end_ms)
        || event.title.is_empty()
        || event.title.encode_utf16().count() > 120
        || event.category.encode_utf16().count() > 60
        || event.location.encode_utf16().count() > 200
        || event.description.encode_utf16().count() > 2000
        || [&event.title, &event.category, &event.location, &event.description].iter().any(|field| field.contains('\0'))
    {
        return Err("Evento no válido");
    }
    Ok(())
}

#[tauri::command]
pub fn import_events(
    database: State<'_, Database>,
    source: String,
    mut events: Vec<Event>,
) -> Result<usize, &'static str> {
    if !matches!(source.as_str(), "xenon" | "oganesson-takenotes") || !(1..=250).contains(&events.len()) {
        return Err("Paquete de intercambio no válido");
    }
    for event in &mut events {
        validate_event(event)?;
    }

    let mut connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    let error = "No se pudo importar el paquete";
    let transaction = connection.transaction().map_err(|_| error)?;
    let mut inserted = 0;
    {
        let mut statement = transaction.prepare(
            "INSERT INTO agenda_events (id, title, start_ms, end_ms, category, color, location,
             description, cancelled, import_source, imported_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
             ON CONFLICT(id) DO NOTHING",
        ).map_err(|_| error)?;
        for event in events {
            inserted += statement.execute(params![
                event.id, event.title, event.start_ms, event.end_ms, event.category,
                event.color.as_str(), event.location, event.description, event.cancelled, source,
            ]).map_err(|_| error)?;
        }
    }
    transaction.commit().map_err(|_| error)?;
    Ok(inserted)
}
