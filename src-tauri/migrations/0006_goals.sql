CREATE TABLE goals (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    category TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('numeric', 'accumulated', 'percentage', 'binary', 'savings')),
    unit TEXT NOT NULL,
    target INTEGER NOT NULL CHECK (target BETWEEN 1 AND 1000000000000),
    start_day TEXT NOT NULL,
    end_day TEXT NOT NULL CHECK (end_day >= start_day),
    linear INTEGER NOT NULL CHECK (linear IN (0, 1))
) STRICT;

CREATE TABLE goal_entries (
    id INTEGER PRIMARY KEY,
    goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    value INTEGER NOT NULL CHECK (value BETWEEN 0 AND 1000000000000)
) STRICT;

CREATE INDEX goal_entries_goal_idx ON goal_entries(goal_id, id);
PRAGMA user_version = 6;
