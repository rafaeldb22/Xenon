CREATE TABLE reading_books (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
    author TEXT NOT NULL,
    total_pages INTEGER NOT NULL CHECK (total_pages BETWEEN 1 AND 100000),
    current_page INTEGER NOT NULL DEFAULT 0 CHECK (current_page BETWEEN 0 AND total_pages),
    started_day TEXT NOT NULL,
    finished_day TEXT,
    notes TEXT NOT NULL,
    rating INTEGER CHECK (rating BETWEEN 1 AND 5),
    CHECK ((finished_day IS NOT NULL) = (current_page = total_pages))
) STRICT;

CREATE TABLE reading_sessions (
    id INTEGER PRIMARY KEY,
    book_id TEXT NOT NULL REFERENCES reading_books(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    page_from INTEGER NOT NULL,
    page_to INTEGER NOT NULL CHECK (page_to > page_from),
    minutes INTEGER CHECK (minutes BETWEEN 1 AND 1440)
) STRICT;
CREATE INDEX reading_sessions_book_idx ON reading_sessions(book_id, day, id);

CREATE TABLE reading_preferences (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    annual_goal INTEGER NOT NULL CHECK (annual_goal BETWEEN 1 AND 1000)
) STRICT;

PRAGMA user_version = 15;
