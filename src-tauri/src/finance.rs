use crate::{agenda::valid_id, priorities::day_is_valid, Database};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;

const MAX_CENTS: i64 = 1_000_000_000;
const FAILURE: &str = "No se pudo acceder a las finanzas";

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Movement {
    id: String,
    day: String,
    kind: Kind,
    cents: i64,
    title: String,
    category: String,
    account: String,
    notes: String,
    recurring_id: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Expense,
    Income,
    Refund,
    Transfer,
}

impl Kind {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Expense => "expense",
            Self::Income => "income",
            Self::Refund => "refund",
            Self::Transfer => "transfer",
        }
    }

    fn from_str(kind: &str) -> rusqlite::Result<Self> {
        match kind {
            "expense" => Ok(Self::Expense),
            "income" => Ok(Self::Income),
            "refund" => Ok(Self::Refund),
            "transfer" => Ok(Self::Transfer),
            _ => Err(rusqlite::Error::InvalidQuery),
        }
    }
}

#[derive(Serialize)]
pub struct CategoryBudget {
    category: String,
    cents: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Month {
    budget: Option<i64>,
    category_budgets: Vec<CategoryBudget>,
    movements: Vec<Movement>,
}

fn valid_month(connection: &Connection, month: &str) -> bool {
    month.len() == 7 && day_is_valid(connection, &format!("{month}-01"))
}

fn valid_text(value: &str, max: usize) -> bool {
    value.encode_utf16().count() <= max && !value.contains('\0')
}

#[tauri::command]
pub fn read_finance_month(database: State<'_, Database>, month: String) -> Result<Month, &'static str> {
    let mut connection = database.0.lock().map_err(|_| FAILURE)?;
    if !valid_month(&connection, &month) { return Err("Mes no válido"); }

    let transaction = connection.transaction().map_err(|_| FAILURE)?;
    let budget = transaction.query_row(
        "SELECT cents FROM finance_month_budgets WHERE month = ?1", [&month], |row| row.get(0),
    ).optional().map_err(|_| FAILURE)?;
    let movements = {
        let mut query = transaction.prepare(
            "SELECT id, day, kind, cents, title, category, account, notes, recurring_id FROM finance_movements
             WHERE day >= ?1 AND day <= ?2 ORDER BY day DESC, id",
        ).map_err(|_| FAILURE)?;
        let rows = query.query_map(params![format!("{month}-01"), format!("{month}-31")], |row| Ok(Movement {
            id: row.get(0)?, day: row.get(1)?, kind: Kind::from_str(row.get_ref(2)?.as_str()?)?,
            cents: row.get(3)?, title: row.get(4)?, category: row.get(5)?, account: row.get(6)?, notes: row.get(7)?, recurring_id: row.get(8)?,
        })).map_err(|_| FAILURE)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|_| FAILURE)?
    };
    let category_budgets = {
        let mut query = transaction.prepare(
            "SELECT category, cents FROM finance_category_budgets WHERE month = ?1 ORDER BY category",
        ).map_err(|_| FAILURE)?;
        let rows = query.query_map([&month], |row| Ok(CategoryBudget { category: row.get(0)?, cents: row.get(1)? }))
            .map_err(|_| FAILURE)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|_| FAILURE)?
    };
    transaction.commit().map_err(|_| FAILURE)?;
    Ok(Month { budget, movements, category_budgets })
}

#[tauri::command]
pub fn save_finance_movement(database: State<'_, Database>, mut movement: Movement, editing: bool) -> Result<(), &'static str> {
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    validate_movement(&connection, &mut movement)?;

    let sql = if editing {
        "UPDATE finance_movements SET day = ?2, kind = ?3, cents = ?4, title = ?5, category = ?6,
         account = ?7, notes = ?8, recurring_id = ?9 WHERE id = ?1"
    } else {
        "INSERT INTO finance_movements (id, day, kind, cents, title, category, account, notes, recurring_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"
    };
    let changed = connection.execute(sql, params![movement.id, movement.day, movement.kind.as_str(),
        movement.cents, movement.title, movement.category, movement.account, movement.notes, movement.recurring_id,
    ]).map_err(|_| FAILURE)?;
    if changed == 0 { return Err("El movimiento ya no existe"); }
    Ok(())
}

#[tauri::command]
pub fn delete_finance_movement(database: State<'_, Database>, id: String) -> Result<(), &'static str> {
    if !valid_id(&id) { return Err("Movimiento no válido"); }
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    connection.execute("DELETE FROM finance_movements WHERE id = ?1", [id]).map_err(|_| FAILURE)?;
    Ok(())
}

#[tauri::command]
pub fn set_finance_budget(database: State<'_, Database>, month: String, cents: Option<i64>) -> Result<(), &'static str> {
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    if !valid_month(&connection, &month) { return Err("Mes no válido"); }
    if let Some(value) = cents {
        if !(0..=MAX_CENTS).contains(&value) { return Err("Presupuesto no válido"); }
        connection.execute("INSERT INTO finance_month_budgets (month, cents) VALUES (?1, ?2)
                            ON CONFLICT(month) DO UPDATE SET cents = excluded.cents", params![month, value])
    } else {
        connection.execute("DELETE FROM finance_month_budgets WHERE month = ?1", [month])
    }.map_err(|_| FAILURE)?;
    Ok(())
}

fn validate_movement(connection: &Connection, movement: &mut Movement) -> Result<(), &'static str> {
    movement.title = movement.title.trim().to_owned();
    if !valid_id(&movement.id) || !day_is_valid(connection, &movement.day)
        || !(1..=MAX_CENTS).contains(&movement.cents) || movement.title.is_empty()
        || !valid_text(&movement.title, 120) || !valid_text(&movement.category, 60)
        || !valid_text(&movement.account, 60) || !valid_text(&movement.notes, 1000)
        || movement.recurring_id.as_ref().is_some_and(|id| !valid_id(id) || !matches!(movement.kind, Kind::Expense))
    { return Err("Movimiento no válido"); }
    Ok(())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ImportRow {
    movement: Movement,
    fingerprint: String,
}

#[derive(Serialize)]
pub struct ImportBatch {
    id: String,
    imported: usize,
}

fn valid_fingerprint(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

#[tauri::command]
pub fn finance_existing_imports(database: State<'_, Database>, fingerprints: Vec<String>) -> Result<Vec<String>, &'static str> {
    if fingerprints.len() > 2000 || fingerprints.iter().any(|value| !valid_fingerprint(value)) {
        return Err("Identificadores de importación no válidos");
    }
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    let mut statement = connection.prepare("SELECT 1 FROM finance_import_rows WHERE fingerprint = ?1").map_err(|_| FAILURE)?;
    let mut existing = Vec::new();
    for fingerprint in fingerprints {
        if statement.exists([&fingerprint]).map_err(|_| FAILURE)? { existing.push(fingerprint); }
    }
    Ok(existing)
}

#[tauri::command]
pub fn import_finance_rows(database: State<'_, Database>, batch_id: String, mut rows: Vec<ImportRow>) -> Result<ImportBatch, &'static str> {
    if !valid_id(&batch_id) || !(1..=2000).contains(&rows.len()) {
        return Err("Lote no válido");
    }
    let mut connection = database.0.lock().map_err(|_| FAILURE)?;
    for row in &mut rows {
        if !valid_fingerprint(&row.fingerprint) { return Err("Identificador de fila no válido"); }
        validate_movement(&connection, &mut row.movement)?;
        if row.movement.recurring_id.is_some() { return Err("Un extracto no puede vincular pagos automáticamente"); }
    }

    let transaction = connection.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(|_| FAILURE)?;
    transaction.execute("INSERT INTO finance_import_batches (id) VALUES (?1)", [&batch_id]).map_err(|_| FAILURE)?;
    let mut imported = 0;
    {
        let mut exists = transaction.prepare("SELECT 1 FROM finance_import_rows WHERE fingerprint = ?1").map_err(|_| FAILURE)?;
        let mut insert = transaction.prepare(
            "INSERT INTO finance_movements (id, day, kind, cents, title, category, account, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        ).map_err(|_| FAILURE)?;
        let mut link = transaction.prepare(
            "INSERT INTO finance_import_rows (fingerprint, movement_id, batch_id) VALUES (?1, ?2, ?3)",
        ).map_err(|_| FAILURE)?;
        for row in rows {
            if exists.exists([&row.fingerprint]).map_err(|_| FAILURE)? { continue; }
            let m = row.movement;
            insert.execute(params![m.id, m.day, m.kind.as_str(), m.cents, m.title, m.category, m.account, m.notes]).map_err(|_| FAILURE)?;
            link.execute(params![row.fingerprint, m.id, batch_id]).map_err(|_| FAILURE)?;
            imported += 1;
        }
    }
    if imported == 0 {
        transaction.execute("DELETE FROM finance_import_batches WHERE id = ?1", [&batch_id]).map_err(|_| FAILURE)?;
    }
    transaction.commit().map_err(|_| FAILURE)?;
    Ok(ImportBatch { id: batch_id, imported })
}

#[tauri::command]
pub fn latest_finance_import(database: State<'_, Database>) -> Result<Option<ImportBatch>, &'static str> {
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    connection.query_row(
        "SELECT b.id, COUNT(r.fingerprint) FROM finance_import_batches b
         JOIN finance_import_rows r ON r.batch_id = b.id AND r.edited = 0
         GROUP BY b.id ORDER BY b.created_at DESC, b.rowid DESC LIMIT 1",
        [], |row| Ok(ImportBatch { id: row.get(0)?, imported: row.get::<_, i64>(1)? as usize }),
    ).optional().map_err(|_| FAILURE)
}

#[tauri::command]
pub fn undo_finance_import(database: State<'_, Database>, batch_id: String) -> Result<(), &'static str> {
    if !valid_id(&batch_id) { return Err("Lote no válido"); }
    let mut connection = database.0.lock().map_err(|_| FAILURE)?;
    let transaction = connection.transaction().map_err(|_| FAILURE)?;
    transaction.execute(
        "DELETE FROM finance_movements WHERE id IN (
            SELECT movement_id FROM finance_import_rows WHERE batch_id = ?1 AND edited = 0
         )", [&batch_id],
    ).map_err(|_| FAILURE)?;
    transaction.execute("DELETE FROM finance_import_batches WHERE id = ?1", [&batch_id]).map_err(|_| FAILURE)?;
    transaction.commit().map_err(|_| FAILURE)
}
#[tauri::command]
pub fn set_finance_category_budget(
    database: State<'_, Database>, month: String, category: String, cents: Option<i64>,
) -> Result<(), &'static str> {
    let category = category.trim();
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    if !valid_month(&connection, &month) || category.is_empty() || !valid_text(category, 60) {
        return Err("Mes o categoría no válidos");
    }
    if let Some(value) = cents {
        if !(0..=MAX_CENTS).contains(&value) { return Err("Presupuesto no válido"); }
        connection.execute(
            "INSERT INTO finance_category_budgets (month, category, cents) VALUES (?1, ?2, ?3)
             ON CONFLICT(month, category) DO UPDATE SET cents = excluded.cents",
            params![month, category, value],
        )
    } else {
        connection.execute(
            "DELETE FROM finance_category_budgets WHERE month = ?1 AND category = ?2",
            params![month, category],
        )
    }.map_err(|_| FAILURE)?;
    Ok(())
}

#[derive(Serialize)]
pub struct CategoryRule {
    pattern: String,
    category: String,
}

#[tauri::command]
pub fn read_finance_rules(database: State<'_, Database>) -> Result<Vec<CategoryRule>, &'static str> {
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    let mut statement = connection
        .prepare("SELECT pattern, category FROM finance_category_rules ORDER BY length(pattern) DESC, pattern")
        .map_err(|_| FAILURE)?;
    let rows = statement.query_map([], |row| Ok(CategoryRule {
        pattern: row.get(0)?, category: row.get(1)?,
    })).map_err(|_| FAILURE)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|_| FAILURE)
}

#[tauri::command]
pub fn save_finance_rule(database: State<'_, Database>, pattern: String, category: Option<String>) -> Result<(), &'static str> {
    let pattern = pattern.trim();
    if pattern.is_empty() || !valid_text(pattern, 120) {
        return Err("Patrón no válido");
    }
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    if let Some(value) = category {
        let value = value.trim();
        if value.is_empty() || !valid_text(value, 60) { return Err("Categoría no válida"); }
        connection.execute(
            "INSERT INTO finance_category_rules (pattern, category) VALUES (?1, ?2)
             ON CONFLICT(pattern) DO UPDATE SET category = excluded.category",
            params![pattern, value],
        )
    } else {
        connection.execute("DELETE FROM finance_category_rules WHERE pattern = ?1", [pattern])
    }.map_err(|_| FAILURE)?;
    Ok(())
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Recurring {
    id: String,
    title: String,
    category: String,
    account: String,
    cents: i64,
    first_day: String,
    frequency: String,
    active: bool,
}

#[tauri::command]
pub fn read_finance_recurring(database: State<'_, Database>) -> Result<Vec<Recurring>, &'static str> {
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    let mut statement = connection.prepare(
        "SELECT id, title, category, account, cents, first_day, frequency, active FROM finance_recurring ORDER BY rowid",
    ).map_err(|_| FAILURE)?;
    let rows = statement.query_map([], |row| Ok(Recurring {
        id: row.get(0)?, title: row.get(1)?, category: row.get(2)?, account: row.get(3)?,
        cents: row.get(4)?, first_day: row.get(5)?, frequency: row.get(6)?, active: row.get(7)?,
    })).map_err(|_| FAILURE)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|_| FAILURE)
}

#[tauri::command]
pub fn save_finance_recurring(database: State<'_, Database>, mut recurring: Recurring, editing: bool) -> Result<(), &'static str> {
    recurring.title = recurring.title.trim().to_owned();
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    if !valid_id(&recurring.id) || !day_is_valid(&connection, &recurring.first_day)
        || !(1..=MAX_CENTS).contains(&recurring.cents) || recurring.title.is_empty()
        || !valid_text(&recurring.title, 120) || !valid_text(&recurring.category, 60)
        || !valid_text(&recurring.account, 60) || !matches!(recurring.frequency.as_str(), "monthly" | "yearly")
    {
        return Err("Gasto recurrente no válido");
    }

    let sql = if editing {
        "UPDATE finance_recurring SET title = ?2, category = ?3, account = ?4, cents = ?5,
         first_day = ?6, frequency = ?7, active = ?8 WHERE id = ?1"
    } else {
        "INSERT INTO finance_recurring (id, title, category, account, cents, first_day, frequency, active)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
    };
    let changed = connection.execute(sql, params![recurring.id, recurring.title, recurring.category, recurring.account,
        recurring.cents, recurring.first_day, recurring.frequency, recurring.active,
    ]).map_err(|_| FAILURE)?;
    if changed == 0 { return Err("El gasto recurrente ya no existe"); }
    Ok(())
}

#[tauri::command]
pub fn read_finance_csv_mapping(database: State<'_, Database>, signature: String) -> Result<Option<Vec<i64>>, &'static str> {
    if !valid_fingerprint(&signature) { return Err("Formato CSV no válido"); }
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    let value: Option<String> = connection.query_row(
        "SELECT columns_json FROM finance_csv_mappings WHERE signature = ?1", [&signature], |row| row.get(0),
    ).optional().map_err(|_| FAILURE)?;
    value.map(|item| serde_json::from_str(&item).map_err(|_| FAILURE)).transpose()
}

#[tauri::command]
pub fn save_finance_csv_mapping(database: State<'_, Database>, signature: String, columns: [i64; 8]) -> Result<(), &'static str> {
    if !valid_fingerprint(&signature) || columns.iter().any(|column| !(-1..100).contains(column))
        || columns[..3].iter().any(|column| *column < 0)
        || columns[0] == columns[1] || columns[0] == columns[2] || columns[1] == columns[2]
    { return Err("Asocia columnas distintas para fecha, concepto e importe"); }
    let connection = database.0.lock().map_err(|_| FAILURE)?;
    let json = serde_json::to_string(&columns).map_err(|_| FAILURE)?;
    connection.execute(
        "INSERT INTO finance_csv_mappings (signature, columns_json) VALUES (?1, ?2)
         ON CONFLICT(signature) DO UPDATE SET columns_json = excluded.columns_json",
        params![signature, json],
    ).map_err(|_| FAILURE)?;
    Ok(())
}
