CREATE TABLE daily_priorities (
    day TEXT NOT NULL CHECK (day = date(day, '+0 days') AND length(day) = 10),
    slot INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 3),
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    completed INTEGER NOT NULL CHECK (completed IN (0, 1)),
    PRIMARY KEY (day, slot)
) STRICT;

PRAGMA user_version = 4;
