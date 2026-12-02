CREATE TABLE finance_import_batches (
    id TEXT PRIMARY KEY NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

CREATE TABLE finance_import_rows (
    fingerprint TEXT PRIMARY KEY NOT NULL CHECK (length(fingerprint) = 64),
    movement_id TEXT NOT NULL UNIQUE REFERENCES finance_movements(id) ON DELETE CASCADE,
    batch_id TEXT REFERENCES finance_import_batches(id) ON DELETE SET NULL,
    edited INTEGER NOT NULL DEFAULT 0 CHECK (edited IN (0, 1))
) STRICT;
CREATE INDEX finance_import_rows_batch_idx ON finance_import_rows(batch_id);
CREATE TRIGGER finance_import_track_edit AFTER UPDATE ON finance_movements
BEGIN
    UPDATE finance_import_rows SET edited = 1 WHERE movement_id = new.id;
END;

PRAGMA user_version = 9;
