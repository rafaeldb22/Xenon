CREATE TABLE finance_movements (
    id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL CHECK (length(day) = 10),
    kind TEXT NOT NULL CHECK (kind IN ('expense', 'income', 'refund', 'transfer')),
    cents INTEGER NOT NULL CHECK (cents BETWEEN 1 AND 1000000000),
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    category TEXT NOT NULL,
    account TEXT NOT NULL,
    notes TEXT NOT NULL
) STRICT;

CREATE INDEX finance_movements_day_idx ON finance_movements(day DESC, id);

CREATE TABLE finance_month_budgets (
    month TEXT PRIMARY KEY NOT NULL CHECK (length(month) = 7),
    cents INTEGER NOT NULL CHECK (cents BETWEEN 0 AND 1000000000)
) STRICT;

PRAGMA user_version = 8;
