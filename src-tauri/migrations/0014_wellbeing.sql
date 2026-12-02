CREATE TABLE workout_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    day TEXT NOT NULL,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    status TEXT NOT NULL CHECK (status IN ('planned','completed','rest')),
    minutes INTEGER CHECK (minutes BETWEEN 1 AND 1440),
    exercises TEXT NOT NULL CHECK (json_valid(exercises) AND json_type(exercises) = 'array')
) STRICT;
CREATE INDEX workout_sessions_day_idx ON workout_sessions(day, id);

CREATE TABLE mood_entries (
    day TEXT PRIMARY KEY NOT NULL,
    level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
    context TEXT NOT NULL,
    note TEXT NOT NULL
) STRICT;

PRAGMA user_version = 14;
