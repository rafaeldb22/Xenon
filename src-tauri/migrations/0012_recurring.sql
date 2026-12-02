CREATE TABLE finance_recurring (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    category TEXT NOT NULL,
    account TEXT NOT NULL,
    cents INTEGER NOT NULL CHECK (cents BETWEEN 1 AND 1000000000),
    first_day TEXT NOT NULL CHECK (length(first_day) = 10),
    frequency TEXT NOT NULL CHECK (frequency IN ('monthly', 'yearly')),
    active INTEGER NOT NULL CHECK (active IN (0, 1))
) STRICT;

ALTER TABLE finance_movements ADD COLUMN recurring_id TEXT REFERENCES finance_recurring(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX finance_recurring_per_month
    ON finance_movements(recurring_id, substr(day, 1, 7)) WHERE recurring_id IS NOT NULL;

PRAGMA user_version = 12;
