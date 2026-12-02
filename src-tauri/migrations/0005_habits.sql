CREATE TABLE habits (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    start_day TEXT NOT NULL CHECK (length(start_day) = 10 AND start_day = date(start_day, '+0 days'))
) STRICT;

CREATE TABLE habit_entries (
    habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    day TEXT NOT NULL CHECK (length(day) = 10 AND day = date(day, '+0 days')),
    PRIMARY KEY (habit_id, day)
) STRICT;

PRAGMA user_version = 5;
