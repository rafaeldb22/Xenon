use crate::{agenda::valid_id, priorities::day_is_valid, Database};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Habit {
    id: String,
    name: String,
    start_day: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    habit_id: String,
    day: String,
}

#[derive(Serialize)]
pub struct HabitHistory {
    habits: Vec<Habit>,
    entries: Vec<Entry>,
}

#[tauri::command]
pub fn read_habits(database: State<'_, Database>) -> Result<HabitHistory, &'static str> {
    let mut connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    let error = "No se pudieron leer los hábitos";
    let transaction = connection.transaction().map_err(|_| error)?;
    let habits = {
        let mut query = transaction.prepare("SELECT id, name, start_day FROM habits ORDER BY start_day, rowid").map_err(|_| error)?;
        let rows = query.query_map([], |row| Ok(Habit {
            id: row.get(0)?,
            name: row.get(1)?,
            start_day: row.get(2)?,
        })).map_err(|_| error)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|_| error)?
    };
    let entries = {
        let mut query = transaction.prepare("SELECT habit_id, day FROM habit_entries ORDER BY habit_id, day").map_err(|_| error)?;
        let rows = query.query_map([], |row| Ok(Entry {
            habit_id: row.get(0)?,
            day: row.get(1)?,
        })).map_err(|_| error)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|_| error)?
    };
    transaction.commit().map_err(|_| error)?;
    Ok(HabitHistory { habits, entries })
}

#[tauri::command]
pub fn save_habit(database: State<'_, Database>, mut habit: Habit, editing: bool) -> Result<(), &'static str> {
    habit.name = habit.name.trim().to_owned();
    let connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    if !valid_id(&habit.id) || !day_is_valid(&connection, &habit.start_day)
        || habit.name.is_empty() || habit.name.encode_utf16().count() > 80 || habit.name.contains('\0')
    {
        return Err("Hábito no válido");
    }

    let error = "No se pudo guardar el hábito";
    let changed = if editing {
        connection.execute("UPDATE habits SET name = ?2 WHERE id = ?1", params![habit.id, habit.name])
    } else {
        connection.execute(
            "INSERT INTO habits (id, name, start_day) VALUES (?1, ?2, ?3)",
            params![habit.id, habit.name, habit.start_day],
        )
    }.map_err(|_| error)?;
    if changed == 0 { return Err(error); }
    Ok(())
}

#[tauri::command]
pub fn set_habit_entry(database: State<'_, Database>, habit_id: String, day: String, completed: bool) -> Result<(), &'static str> {
    let connection = database.0.lock().map_err(|_| "SQLite no disponible")?;
    if !valid_id(&habit_id) || !day_is_valid(&connection, &day) {
        return Err("Registro no válido");
    }
    let error = "No se pudo guardar el registro";
    let eligible: bool = connection.query_row(
        "SELECT EXISTS(SELECT 1 FROM habits WHERE id = ?1 AND start_day <= ?2)",
        params![habit_id, day],
        |row| row.get(0),
    ).map_err(|_| error)?;
    if !eligible { return Err("El hábito aún no había empezado"); }

    if completed {
        connection.execute(
            "INSERT INTO habit_entries (habit_id, day) VALUES (?1, ?2) ON CONFLICT(habit_id, day) DO NOTHING",
            params![habit_id, day],
        )
    } else {
        connection.execute(
            "DELETE FROM habit_entries WHERE habit_id = ?1 AND day = ?2",
            params![habit_id, day],
        )
    }.map_err(|_| error)?;
    Ok(())
}
