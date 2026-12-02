CREATE TABLE agenda_events (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL CHECK (end_ms > start_ms),
    category TEXT NOT NULL,
    color TEXT NOT NULL CHECK (color IN ('violet', 'green', 'blue', 'amber')),
    location TEXT NOT NULL,
    description TEXT NOT NULL,
    cancelled INTEGER NOT NULL CHECK (cancelled IN (0, 1))
) STRICT;
CREATE INDEX agenda_events_start_idx ON agenda_events(start_ms, id);
PRAGMA user_version = 2;
