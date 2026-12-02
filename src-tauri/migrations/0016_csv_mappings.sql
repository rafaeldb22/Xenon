CREATE TABLE finance_csv_mappings (
    signature TEXT PRIMARY KEY NOT NULL CHECK (length(signature) = 64),
    columns_json TEXT NOT NULL CHECK (json_valid(columns_json) AND json_array_length(columns_json) = 8)
) STRICT;

PRAGMA user_version = 16;
