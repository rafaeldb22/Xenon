ALTER TABLE workout_sessions ADD COLUMN source TEXT CHECK (source = 'alpha-progression');

PRAGMA user_version = 17;
