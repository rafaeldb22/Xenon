use crate::{priorities::day_is_valid, Database};
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;

const FAILURE: &str = "No se pudo acceder al registro de salud";

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct HealthDay {
    day: String,
    sleep_minutes: Option<i64>,
    steps: Option<i64>,
    water_ml: Option<i64>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Preferences {
    glass_ml: i64,
    steps_goal: Option<i64>,
    water_goal_ml: Option<i64>,
    sleep_goal_minutes: Option<i64>,
}

#[derive(Serialize)]
pub struct HealthWindow {
    days: Vec<HealthDay>,
    preferences: Option<Preferences>,
}

#[tauri::command]
pub fn read_health(database: State<'_, Database>, first: String, last: String) -> Result<HealthWindow, &'static str> {
    let mut connection = database.0.lock().map_err(|_| FAILURE)?;
    if first > last || !day_is_valid(&connection, &first) || !day_is_valid(&connection, &last) {
        return Err("Intervalo no válido");
    }

    let transaction = connection.transaction().map_err(|_| FAILURE)?;
    let preferences = transaction.query_row(
        "SELECT glass_ml, steps_goal, water_goal_ml, sleep_goal_minutes FROM health_preferences WHERE id = 1", [],
        |row| Ok(Preferences { glass_ml: row.get(0)?, steps_goal: row.get(1)?, water_goal_ml: row.get(2)?, sleep_goal_minutes: row.get(3)? }),
    ).optional().map_err(|_| FAILURE)?;
    let days = {
        let mut statement = transaction.prepare(
            "SELECT day, sleep_minutes, steps, water_ml FROM health_days WHERE day BETWEEN ?1 AND ?2 ORDER BY day",
        ).map_err(|_| FAILURE)?;
        let rows = statement.query_map(params![first, last], |row| Ok(HealthDay {
            day: row.get(0)?, sleep_minutes: row.get(1)?, steps: row.get(2)?, water_ml: row.get(3)?,
        })).map_err(|_| FAILURE)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|_| FAILURE)?
    };
    transaction.commit().map_err(|_| FAILURE)?;
    Ok(HealthWindow { days, preferences })
}

#[tauri::command]
pub fn save_health_day(database: State<'_, Database>, entry: HealthDay) -> Result<(), &'static str> {
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    if !day_is_valid(&connection, &entry.day) || !in_range(entry.sleep_minutes, 0, 1440)
        || !in_range(entry.steps, 0, 200000) || !in_range(entry.water_ml, 0, 30000)
    {
        return Err("Registro de salud no válido");
    }
    if entry.sleep_minutes.is_none() && entry.steps.is_none() && entry.water_ml.is_none() {
        connection.execute("DELETE FROM health_days WHERE day = ?1", [&entry.day])
    } else {
        connection.execute(
            "INSERT INTO health_days (day, sleep_minutes, steps, water_ml) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(day) DO UPDATE SET sleep_minutes = excluded.sleep_minutes, steps = excluded.steps,
             water_ml = excluded.water_ml",
            params![entry.day, entry.sleep_minutes, entry.steps, entry.water_ml],
        )
    }.map_err(|_| FAILURE)?;
    Ok(())
}

#[tauri::command]
pub fn adjust_health_water(database: State<'_, Database>, day: String, change: i64) -> Result<(), &'static str> {
    let mut connection = database.0.lock().map_err(|_| FAILURE)?;
    if !day_is_valid(&connection, &day) || change == 0 || !(-2000..=2000).contains(&change) {
        return Err("Ajuste de agua no válido");
    }
    let transaction = connection.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|_| FAILURE)?;
    let previous: Option<i64> = transaction.query_row(
        "SELECT water_ml FROM health_days WHERE day = ?1", [&day], |row| row.get::<_, Option<i64>>(0),
    ).optional().map_err(|_| FAILURE)?.flatten();
    let value = previous.unwrap_or(0) + change;
    if !(0..=30000).contains(&value) { return Err("El ajuste supera el intervalo permitido"); }
    transaction.execute(
        "INSERT INTO health_days (day, water_ml) VALUES (?1, ?2)
         ON CONFLICT(day) DO UPDATE SET water_ml = excluded.water_ml",
        params![day, value],
    ).map_err(|_| FAILURE)?;
    transaction.commit().map_err(|_| FAILURE)
}

#[tauri::command]
pub fn save_health_preferences(database: State<'_, Database>, preferences: Preferences) -> Result<(), &'static str> {
    if !(1..=2000).contains(&preferences.glass_ml) || !in_range(preferences.steps_goal, 1, 200000)
        || !in_range(preferences.water_goal_ml, 1, 30000) || !in_range(preferences.sleep_goal_minutes, 1, 1440)
    {
        return Err("Preferencias de salud no válidas");
    }
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    connection.execute(
        "INSERT INTO health_preferences (id, glass_ml, steps_goal, water_goal_ml, sleep_goal_minutes)
         VALUES (1, ?1, ?2, ?3, ?4)
         ON CONFLICT(id) DO UPDATE SET glass_ml = excluded.glass_ml, steps_goal = excluded.steps_goal,
         water_goal_ml = excluded.water_goal_ml, sleep_goal_minutes = excluded.sleep_goal_minutes",
        params![preferences.glass_ml, preferences.steps_goal, preferences.water_goal_ml, preferences.sleep_goal_minutes],
    ).map_err(|_| FAILURE)?;
    Ok(())
}

fn in_range(value: Option<i64>, min: i64, max: i64) -> bool {
    value.is_none_or(|value| (min..=max).contains(&value))
}
