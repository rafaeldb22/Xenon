use crate::{agenda::valid_id, priorities::day_is_valid, Database};
use rusqlite::{params, types::Type};
use serde::{Deserialize, Serialize};
use tauri::State;

const ERROR: &str = "No se pudo acceder al registro personal";

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Exercise {
    name: String,
    sets: Option<i64>,
    reps: Option<i64>,
    grams: Option<i64>,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Workout {
    id: String,
    day: String,
    title: String,
    status: String,
    minutes: Option<i64>,
    exercises: Vec<Exercise>,
    #[serde(skip_serializing_if = "Option::is_none")]
    source: Option<WorkoutSource>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
enum WorkoutSource {
    AlphaProgression,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Mood {
    day: String,
    level: i64,
    context: String,
    note: String,
}

fn valid_text(value: &str, max: usize) -> bool {
    value.encode_utf16().count() <= max && !value.contains('\0')
}

fn valid_window(connection: &rusqlite::Connection, first: &str, last: &str) -> bool {
    first <= last && day_is_valid(connection, first) && day_is_valid(connection, last)
}

#[tauri::command]
pub fn read_workouts(database: State<'_, Database>, first: String, last: String) -> Result<Vec<Workout>, &'static str> {
    let connection = database.0.lock().map_err(|_| ERROR)?;
    if !valid_window(&connection, &first, &last) { return Err("Intervalo no válido"); }
    let mut statement = connection.prepare(
        "SELECT id, day, title, status, minutes, exercises, source IS NOT NULL FROM workout_sessions
         WHERE day BETWEEN ?1 AND ?2 ORDER BY day DESC, rowid DESC",
    ).map_err(|_| ERROR)?;
    let rows = statement.query_map(params![first, last], |row| {
        let json: String = row.get(5)?;
        Ok(Workout {
            id: row.get(0)?, day: row.get(1)?, title: row.get(2)?, status: row.get(3)?, minutes: row.get(4)?,
            exercises: serde_json::from_str(&json).map_err(|error|
                rusqlite::Error::FromSqlConversionFailure(5, Type::Text, Box::new(error)))?,
            source: row.get::<_, bool>(6)?.then_some(WorkoutSource::AlphaProgression),
        })
    }).map_err(|_| ERROR)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|_| ERROR)
}

#[tauri::command]
pub fn save_workout(database: State<'_, Database>, mut workout: Workout, editing: bool) -> Result<(), &'static str> {
    let connection = database.0.lock().map_err(|_| ERROR)?;
    validate_workout(&connection, &mut workout)?;

    let json = serde_json::to_string(&workout.exercises).map_err(|_| ERROR)?;
    let sql = if editing {
        "UPDATE workout_sessions SET day = ?2, title = ?3, status = ?4, minutes = ?5, exercises = ?6 WHERE id = ?1"
    } else {
        "INSERT INTO workout_sessions (id, day, title, status, minutes, exercises) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
    };
    let changed = connection.execute(sql, params![workout.id, workout.day, workout.title, workout.status, workout.minutes, json])
        .map_err(|_| ERROR)?;
    if changed == 0 { return Err("La sesión ya no existe"); }
    Ok(())
}

#[tauri::command]
pub fn delete_workout(database: State<'_, Database>, id: String) -> Result<(), &'static str> {
    if !valid_id(&id) { return Err("Sesión no válida"); }
    let connection = database.0.lock().map_err(|_| ERROR)?;
    connection.execute("DELETE FROM workout_sessions WHERE id = ?1", [id]).map_err(|_| ERROR)?;
    Ok(())
}

#[tauri::command]
pub fn read_moods(database: State<'_, Database>, first: String, last: String) -> Result<Vec<Mood>, &'static str> {
    let connection = database.0.lock().map_err(|_| ERROR)?;
    if !valid_window(&connection, &first, &last) { return Err("Intervalo no válido"); }
    let mut statement = connection.prepare(
        "SELECT day, level, context, note FROM mood_entries WHERE day BETWEEN ?1 AND ?2 ORDER BY day",
    ).map_err(|_| ERROR)?;
    let rows = statement.query_map(params![first, last], |row| Ok(Mood {
        day: row.get(0)?, level: row.get(1)?, context: row.get(2)?, note: row.get(3)?,
    })).map_err(|_| ERROR)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|_| ERROR)
}

#[tauri::command]
pub fn save_mood(database: State<'_, Database>, mood: Mood) -> Result<(), &'static str> {
    let connection = database.0.lock().map_err(|_| ERROR)?;
    if !day_is_valid(&connection, &mood.day) || !(1..=5).contains(&mood.level)
        || !valid_text(&mood.context, 120) || !valid_text(&mood.note, 2000)
    { return Err("Registro de ánimo no válido"); }
    connection.execute(
        "INSERT INTO mood_entries (day, level, context, note) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(day) DO UPDATE SET level = excluded.level, context = excluded.context, note = excluded.note",
        params![mood.day, mood.level, mood.context, mood.note],
    ).map_err(|_| ERROR)?;
    Ok(())
}

#[tauri::command]
pub fn delete_mood(database: State<'_, Database>, day: String) -> Result<(), &'static str> {
    let connection = database.0.lock().map_err(|_| ERROR)?;
    if !day_is_valid(&connection, &day) { return Err("Fecha no válida"); }
    connection.execute("DELETE FROM mood_entries WHERE day = ?1", [day]).map_err(|_| ERROR)?;
    Ok(())
}

fn validate_workout(connection: &rusqlite::Connection, workout: &mut Workout) -> Result<(), &'static str> {
    workout.title = workout.title.trim().into();
    if !valid_id(&workout.id) || !day_is_valid(connection, &workout.day)
        || workout.title.is_empty() || !valid_text(&workout.title, 120)
        || !matches!(workout.status.as_str(), "planned" | "completed" | "rest")
        || workout.minutes.is_some_and(|minutes| !(1..=1440).contains(&minutes))
        || (workout.status == "rest" && (workout.minutes.is_some() || !workout.exercises.is_empty()))
        || workout.exercises.len() > 25
        || workout.exercises.iter().any(|exercise| exercise.name.trim().is_empty()
            || !valid_text(&exercise.name, 100)
            || exercise.sets.is_some_and(|sets| !(1..=200).contains(&sets))
            || exercise.reps.is_some_and(|reps| !(1..=1000).contains(&reps))
            || exercise.grams.is_some_and(|grams| !(0..=2_000_000).contains(&grams)))
    { return Err("Sesión no válida"); }

    Ok(())
}

#[tauri::command]
pub fn import_workout_plan(database: State<'_, Database>, mut sessions: Vec<Workout>) -> Result<usize, &'static str> {
    if !(1..=168).contains(&sessions.len()) { return Err("Número de sesiones no válido"); }
    let mut connection = database.0.lock().map_err(|_| ERROR)?;
    for item in &mut sessions {
        if item.status != "planned" { return Err("Solo se pueden importar sesiones previstas"); }
        validate_workout(&connection, item)?;
    }
    let transaction = connection.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|_| ERROR)?;
    let mut added = 0;
    {
        let mut insert = transaction.prepare(
            "INSERT INTO workout_sessions (id, day, title, status, minutes, exercises, source)
             VALUES (?1, ?2, ?3, 'planned', ?4, ?5, 'alpha-progression') ON CONFLICT(id) DO NOTHING",
        ).map_err(|_| ERROR)?;
        for item in sessions {
            let exercises = serde_json::to_string(&item.exercises).map_err(|_| ERROR)?;
            added += insert.execute(params![item.id, item.day, item.title, item.minutes, exercises]).map_err(|_| ERROR)?;
        }
    }
    transaction.commit().map_err(|_| ERROR)?;
    Ok(added)
}
