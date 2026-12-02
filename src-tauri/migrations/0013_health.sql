CREATE TABLE health_days (
    day TEXT PRIMARY KEY NOT NULL,
    sleep_minutes INTEGER CHECK (sleep_minutes BETWEEN 0 AND 1440),
    steps INTEGER CHECK (steps BETWEEN 0 AND 200000),
    water_ml INTEGER CHECK (water_ml BETWEEN 0 AND 30000),
    CHECK (sleep_minutes IS NOT NULL OR steps IS NOT NULL OR water_ml IS NOT NULL)
) STRICT;

CREATE TABLE health_preferences (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    glass_ml INTEGER NOT NULL CHECK (glass_ml BETWEEN 1 AND 2000),
    steps_goal INTEGER CHECK (steps_goal BETWEEN 1 AND 200000),
    water_goal_ml INTEGER CHECK (water_goal_ml BETWEEN 1 AND 30000),
    sleep_goal_minutes INTEGER CHECK (sleep_goal_minutes BETWEEN 1 AND 1440)
) STRICT;

PRAGMA user_version = 13;
