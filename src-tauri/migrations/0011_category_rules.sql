CREATE TABLE finance_category_rules (
    pattern TEXT PRIMARY KEY NOT NULL CHECK (length(pattern) BETWEEN 1 AND 120),
    category TEXT NOT NULL CHECK (length(category) BETWEEN 1 AND 60)
) STRICT;

PRAGMA user_version = 11;
