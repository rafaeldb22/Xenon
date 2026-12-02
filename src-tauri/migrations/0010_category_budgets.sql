CREATE TABLE finance_category_budgets (
    month TEXT NOT NULL CHECK (length(month) = 7),
    category TEXT NOT NULL CHECK (length(category) BETWEEN 1 AND 60),
    cents INTEGER NOT NULL CHECK (cents BETWEEN 0 AND 1000000000),
    PRIMARY KEY (month, category)
) STRICT;

PRAGMA user_version = 10;
