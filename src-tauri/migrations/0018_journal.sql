CREATE TABLE journal_entries (
    day TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(title) <= 120),
    body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 12000)
) STRICT;

PRAGMA user_version = 18;
