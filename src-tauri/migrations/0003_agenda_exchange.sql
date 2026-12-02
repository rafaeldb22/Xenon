ALTER TABLE agenda_events ADD COLUMN import_source TEXT CHECK (import_source IN ('xenon', 'oganesson-takenotes'));
ALTER TABLE agenda_events ADD COLUMN imported_at TEXT;
PRAGMA user_version = 3;
