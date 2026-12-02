use crate::{agenda::valid_id, priorities::day_is_valid, Database};
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;

const MAX_QUANTITY: i64 = 1_000_000_000_000;
const FAILURE: &str = "No se pudo acceder a los objetivos";

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Goal {
    id: String,
    title: String,
    category: String,
    kind: String,
    unit: String,
    target: i64,
    start_day: String,
    end_day: String,
    linear: bool,
    #[serde(default)]
    milestones: Vec<Milestone>,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Milestone {
    title: String,
    done: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    id: i64,
    goal_id: String,
    day: String,
    value: i64,
}

#[derive(Serialize)]
pub struct History {
    goals: Vec<Goal>,
    entries: Vec<Entry>,
}

#[tauri::command]
pub fn read_goals(database: State<'_, Database>) -> Result<History, &'static str> {
    let mut connection = database.0.lock().map_err(|_| FAILURE)?;
    let transaction = connection.transaction().map_err(|_| FAILURE)?;
    let mut goals = {
        let mut statement = transaction.prepare(
            "SELECT id, title, category, kind, unit, target, start_day, end_day, linear
             FROM goals ORDER BY end_day, rowid",
        ).map_err(|_| FAILURE)?;
        let rows = statement.query_map([], |row| Ok(Goal {
            id: row.get(0)?, title: row.get(1)?, category: row.get(2)?, kind: row.get(3)?,
            unit: row.get(4)?, target: row.get(5)?, start_day: row.get(6)?,
            end_day: row.get(7)?, linear: row.get(8)?, milestones: Vec::new(),
        })).map_err(|_| FAILURE)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|_| FAILURE)?
    };
    {
        let mut statement = transaction.prepare(
            "SELECT title, done FROM goal_milestones WHERE goal_id = ?1 ORDER BY position",
        ).map_err(|_| FAILURE)?;
        for goal in goals.iter_mut().filter(|goal| goal.kind == "milestones") {
            let rows = statement.query_map([&goal.id], |row| Ok(Milestone {
                title: row.get(0)?, done: row.get(1)?,
            })).map_err(|_| FAILURE)?;
            goal.milestones = rows.collect::<Result<Vec<_>, _>>().map_err(|_| FAILURE)?;
        }
    }
    let entries = {
        let mut statement = transaction.prepare("SELECT id, goal_id, day, value FROM goal_entries ORDER BY id").map_err(|_| FAILURE)?;
        let rows = statement.query_map([], |row| Ok(Entry {
            id: row.get(0)?, goal_id: row.get(1)?, day: row.get(2)?, value: row.get(3)?,
        })).map_err(|_| FAILURE)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|_| FAILURE)?
    };
    transaction.commit().map_err(|_| FAILURE)?;
    Ok(History { goals, entries })
}

fn valid_text(value: &str, max: usize) -> bool {
    value.encode_utf16().count() <= max && !value.contains('\0')
}

#[tauri::command]
pub fn save_goal(database: State<'_, Database>, mut goal: Goal, editing: bool) -> Result<(), &'static str> {
    goal.title = goal.title.trim().to_owned();
    for milestone in &mut goal.milestones {
        milestone.title = milestone.title.trim().to_owned();
    }
    let valid_target = match goal.kind.as_str() {
        "milestones" => !goal.linear && (1..=20).contains(&goal.milestones.len())
            && goal.target == goal.milestones.len() as i64 * 100
            && goal.milestones.iter().all(|milestone| !milestone.title.is_empty()
                && valid_text(&milestone.title, 100) && (editing || !milestone.done)),
        "numeric" | "accumulated" | "savings" => (1..=MAX_QUANTITY).contains(&goal.target),
        "percentage" => goal.target == 10_000,
        "binary" => goal.target == 100 && !goal.linear,
        _ => false,
    };
    let mut connection = database.0.lock().map_err(|_| FAILURE)?;
    if !valid_id(&goal.id) || !valid_target || (goal.kind != "milestones" && !goal.milestones.is_empty()) || goal.title.is_empty() || !valid_text(&goal.title, 120)
        || !valid_text(&goal.category, 60) || !valid_text(&goal.unit, 30)
        || !day_is_valid(&connection, &goal.start_day) || !day_is_valid(&connection, &goal.end_day)
        || goal.start_day > goal.end_day
    {
        return Err("Objetivo no válido");
    }

    let sql = if editing {
        "UPDATE goals SET title = ?2, category = ?3, unit = ?5, target = ?6, start_day = ?7,
         end_day = ?8, linear = ?9 WHERE id = ?1 AND kind = ?4 AND (kind != 'milestones' OR target = ?6)"
    } else {
        "INSERT INTO goals (id, title, category, kind, unit, target, start_day, end_day, linear)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"
    };
    let transaction = connection.transaction().map_err(|_| FAILURE)?;
    let changed = transaction.execute(sql, params![
        goal.id, goal.title, goal.category, goal.kind, goal.unit, goal.target, goal.start_day, goal.end_day, goal.linear,
    ]).map_err(|_| FAILURE)?;
    if changed == 0 { return Err("El objetivo ya no existe o ha cambiado"); }
    if !editing {
        for (index, milestone) in goal.milestones.iter().enumerate() {
            transaction.execute(
                "INSERT INTO goal_milestones (goal_id, position, title, done) VALUES (?1, ?2, ?3, 0)",
                params![goal.id, index as i64, milestone.title],
            ).map_err(|_| FAILURE)?;
        }
    }
    transaction.commit().map_err(|_| FAILURE)
}

#[tauri::command]
pub fn record_goal_progress(database: State<'_, Database>, goal_id: String, day: String, amount: i64) -> Result<(), &'static str> {
    let mut connection = database.0.lock().map_err(|_| FAILURE)?;
    if !valid_id(&goal_id) || !day_is_valid(&connection, &day) || !(-MAX_QUANTITY..=MAX_QUANTITY).contains(&amount) {
        return Err("Registro no válido");
    }
    let transaction = connection.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(|_| FAILURE)?;
    let (kind, start): (String, String) = transaction.query_row(
        "SELECT kind, start_day FROM goals WHERE id = ?1", [&goal_id], |row| Ok((row.get(0)?, row.get(1)?)),
    ).optional().map_err(|_| FAILURE)?.ok_or("El objetivo ya no existe")?;
    if day < start { return Err("El objetivo aún no ha empezado"); }

    let current: i64 = transaction.query_row(
        "SELECT value FROM goal_entries WHERE goal_id = ?1 ORDER BY id DESC LIMIT 1", [&goal_id], |row| row.get(0),
    ).optional().map_err(|_| FAILURE)?.unwrap_or(0);
    let value = match kind.as_str() {
        "milestones" => return Err("Marca un hito para actualizar este objetivo"),
        "accumulated" | "savings" => current + amount,
        "binary" if amount != 0 && amount != 100 => return Err("Registro no válido"),
        "percentage" if amount > 10_000 => return Err("Registro no válido"),
        _ => amount,
    };
    if !(0..=MAX_QUANTITY).contains(&value) { return Err("Registro no válido"); }
    if value != current {
        transaction.execute("INSERT INTO goal_entries (goal_id, day, value) VALUES (?1, ?2, ?3)", params![goal_id, day, value]).map_err(|_| FAILURE)?;
    }
    transaction.commit().map_err(|_| FAILURE)
}

#[tauri::command]
pub fn set_goal_milestone(
    database: State<'_, Database>, goal_id: String, position: i64, day: String, done: bool,
) -> Result<(), &'static str> {
    let mut connection = database.0.lock().map_err(|_| FAILURE)?;
    if !valid_id(&goal_id) || !(0..20).contains(&position) || !day_is_valid(&connection, &day) {
        return Err("Hito no válido");
    }
    let transaction = connection.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|_| FAILURE)?;
    let (previous, start): (bool, String) = transaction.query_row(
        "SELECT m.done, g.start_day FROM goal_milestones m JOIN goals g ON g.id = m.goal_id
         WHERE g.kind = 'milestones' AND m.goal_id = ?1 AND m.position = ?2",
        params![goal_id, position], |row| Ok((row.get(0)?, row.get(1)?)),
    ).optional().map_err(|_| FAILURE)?.ok_or("El hito ya no existe")?;
    if day < start { return Err("El objetivo aún no ha empezado"); }
    if previous != done {
        transaction.execute("UPDATE goal_milestones SET done = ?3 WHERE goal_id = ?1 AND position = ?2",
            params![goal_id, position, done]).map_err(|_| FAILURE)?;
        transaction.execute(
            "INSERT INTO goal_entries (goal_id, day, value)
             SELECT ?1, ?2, COUNT(*) * 100 FROM goal_milestones WHERE goal_id = ?1 AND done = 1",
            params![goal_id, day],
        ).map_err(|_| FAILURE)?;
    }
    transaction.commit().map_err(|_| FAILURE)
}
