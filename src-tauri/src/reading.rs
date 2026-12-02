use crate::{agenda::valid_id, priorities::day_is_valid, Database};
use rusqlite::{params, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};
use tauri::State;

const ERROR: &str = "No se pudo acceder al registro de lectura";

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BookDetails {
    id: String,
    title: String,
    author: String,
    total_pages: i64,
    started_day: String,
    notes: String,
    rating: Option<i64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Book {
    #[serde(flatten)]
    details: BookDetails,
    current_page: i64,
    finished_day: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadingSession {
    id: i64,
    book_id: String,
    day: String,
    page_from: i64,
    page_to: i64,
    minutes: Option<i64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    books: Vec<Book>,
    sessions: Vec<ReadingSession>,
    annual_goal: Option<i64>,
}

fn valid_text(value: &str, max: usize) -> bool {
    value.encode_utf16().count() <= max && !value.contains('\0')
}

#[tauri::command]
pub fn read_library(database: State<'_, Database>) -> Result<Library, &'static str> {
    let mut connection = database.0.lock().map_err(|_| ERROR)?;
    let transaction = connection.transaction().map_err(|_| ERROR)?;
    let books = {
        let mut statement = transaction.prepare(
            "SELECT id, title, author, total_pages, started_day, notes, rating, current_page, finished_day
             FROM reading_books ORDER BY started_day DESC, rowid DESC",
        ).map_err(|_| ERROR)?;
        let rows = statement.query_map([], |row| Ok(Book {
            details: BookDetails {
                id: row.get(0)?, title: row.get(1)?, author: row.get(2)?, total_pages: row.get(3)?,
                started_day: row.get(4)?, notes: row.get(5)?, rating: row.get(6)?,
            },
            current_page: row.get(7)?, finished_day: row.get(8)?,
        })).map_err(|_| ERROR)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|_| ERROR)?
    };
    let sessions = {
        let mut statement = transaction.prepare(
            "SELECT id, book_id, day, page_from, page_to, minutes FROM reading_sessions ORDER BY id",
        ).map_err(|_| ERROR)?;
        let rows = statement.query_map([], |row| Ok(ReadingSession {
            id: row.get(0)?, book_id: row.get(1)?, day: row.get(2)?, page_from: row.get(3)?,
            page_to: row.get(4)?, minutes: row.get(5)?,
        })).map_err(|_| ERROR)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|_| ERROR)?
    };
    let annual_goal = transaction.query_row(
        "SELECT annual_goal FROM reading_preferences WHERE id = 1", [], |row| row.get(0),
    ).optional().map_err(|_| ERROR)?;
    transaction.commit().map_err(|_| ERROR)?;
    Ok(Library { books, sessions, annual_goal })
}

#[tauri::command]
pub fn save_reading_book(database: State<'_, Database>, mut details: BookDetails, editing: bool) -> Result<(), &'static str> {
    details.title = details.title.trim().into();
    let mut connection = database.0.lock().map_err(|_| ERROR)?;
    if !valid_id(&details.id) || !day_is_valid(&connection, &details.started_day)
        || details.title.is_empty() || !valid_text(&details.title, 160)
        || !valid_text(&details.author, 120) || !valid_text(&details.notes, 4000)
        || !(1..=100_000).contains(&details.total_pages)
        || details.rating.is_some_and(|rating| !(1..=5).contains(&rating))
    { return Err("Libro no válido"); }

    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate).map_err(|_| ERROR)?;
    let sql = if editing {
        let (current_page, finished, first_session): (i64, Option<String>, Option<String>) = transaction.query_row(
            "SELECT current_page, finished_day, (SELECT MIN(day) FROM reading_sessions WHERE book_id = ?1)
             FROM reading_books WHERE id = ?1", [&details.id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        ).optional().map_err(|_| ERROR)?.ok_or("El libro ya no existe")?;
        if first_session.is_some_and(|day| details.started_day > day) {
            return Err("La fecha de inicio no puede ser posterior a la primera sesión");
        }
        if (finished.is_some() && details.total_pages != current_page)
            || (finished.is_none() && details.total_pages <= current_page)
        {
            return Err("El total de páginas no es compatible con el progreso registrado");
        }
        "UPDATE reading_books SET title = ?2, author = ?3, total_pages = ?4, started_day = ?5,
         notes = ?6, rating = ?7 WHERE id = ?1"
    } else {
        "INSERT INTO reading_books (id, title, author, total_pages, started_day, notes, rating)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"
    };
    transaction.execute(sql, params![details.id, details.title, details.author, details.total_pages,
        details.started_day, details.notes, details.rating]).map_err(|_| ERROR)?;
    transaction.commit().map_err(|_| ERROR)
}

#[tauri::command]
pub fn record_reading_session(
    database: State<'_, Database>, book_id: String, day: String, page: i64, minutes: Option<i64>, previous_page: i64,
) -> Result<(), &'static str> {
    let mut connection = database.0.lock().map_err(|_| ERROR)?;
    if !valid_id(&book_id) || !day_is_valid(&connection, &day) || minutes.is_some_and(|time| !(1..=1440).contains(&time)) {
        return Err("Sesión no válida");
    }
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate).map_err(|_| ERROR)?;
    let (total, current, started, previous_day): (i64, i64, String, Option<String>) = transaction.query_row(
        "SELECT total_pages, current_page, started_day, (SELECT MAX(day) FROM reading_sessions WHERE book_id = ?1)
         FROM reading_books WHERE id = ?1",
        [&book_id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
    ).optional().map_err(|_| ERROR)?.ok_or("El libro ya no existe")?;
    if current != previous_page { return Err("El progreso del libro ha cambiado"); }
    if page <= current || page > total { return Err("La página debe avanzar sin superar el total del libro"); }
    if day < started || previous_day.is_some_and(|previous| day < previous) {
        return Err("La sesión debe seguir el orden del historial");
    }
    let finished_day = if page == total { Some(day.as_str()) } else { None };
    transaction.execute(
        "INSERT INTO reading_sessions (book_id, day, page_from, page_to, minutes) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![book_id, day, current, page, minutes],
    ).map_err(|_| ERROR)?;
    transaction.execute(
        "UPDATE reading_books SET current_page = ?2, finished_day = ?3 WHERE id = ?1",
        params![book_id, page, finished_day],
    ).map_err(|_| ERROR)?;
    transaction.commit().map_err(|_| ERROR)
}

#[tauri::command]
pub fn undo_reading_session(database: State<'_, Database>, book_id: String, session_id: i64) -> Result<(), &'static str> {
    if !valid_id(&book_id) || session_id < 1 { return Err("Sesión no válida"); }
    let mut connection = database.0.lock().map_err(|_| ERROR)?;
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate).map_err(|_| ERROR)?;
    let (id, page_from): (i64, i64) = transaction.query_row(
        "SELECT id, page_from FROM reading_sessions WHERE book_id = ?1 ORDER BY id DESC LIMIT 1",
        [&book_id], |row| Ok((row.get(0)?, row.get(1)?)),
    ).optional().map_err(|_| ERROR)?.ok_or("No hay sesiones para deshacer")?;
    if id != session_id { return Err("Solo se puede deshacer la última sesión"); }
    transaction.execute("DELETE FROM reading_sessions WHERE id = ?1", [id]).map_err(|_| ERROR)?;
    transaction.execute(
        "UPDATE reading_books SET current_page = ?2, finished_day = NULL WHERE id = ?1", params![book_id, page_from],
    ).map_err(|_| ERROR)?;
    transaction.commit().map_err(|_| ERROR)
}

#[tauri::command]
pub fn save_reading_goal(database: State<'_, Database>, annual_goal: Option<i64>) -> Result<(), &'static str> {
    let connection = database.0.lock().map_err(|_| ERROR)?;
    if let Some(value) = annual_goal {
        if !(1..=1000).contains(&value) { return Err("Objetivo anual no válido"); }
        connection.execute(
            "INSERT INTO reading_preferences (id, annual_goal) VALUES (1, ?1)
             ON CONFLICT(id) DO UPDATE SET annual_goal = excluded.annual_goal", [value],
        )
    } else {
        connection.execute("DELETE FROM reading_preferences WHERE id = 1", [])
    }.map_err(|_| ERROR)?;
    Ok(())
}
