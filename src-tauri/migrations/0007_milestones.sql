CREATE TABLE goals_v7 (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    category TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('numeric', 'accumulated', 'percentage', 'binary', 'savings', 'milestones')),
    unit TEXT NOT NULL,
    target INTEGER NOT NULL CHECK (target BETWEEN 1 AND 1000000000000),
    start_day TEXT NOT NULL,
    end_day TEXT NOT NULL CHECK (end_day >= start_day),
    linear INTEGER NOT NULL CHECK (linear IN (0, 1))
) STRICT;

CREATE TABLE goal_entries_v7 (
    id INTEGER PRIMARY KEY,
    goal_id TEXT NOT NULL REFERENCES goals_v7(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    value INTEGER NOT NULL CHECK (value BETWEEN 0 AND 1000000000000)
) STRICT;

INSERT INTO goals_v7 SELECT * FROM goals;
INSERT INTO goal_entries_v7 SELECT * FROM goal_entries;
DROP TABLE goal_entries;
DROP TABLE goals;
ALTER TABLE goals_v7 RENAME TO goals;
ALTER TABLE goal_entries_v7 RENAME TO goal_entries;
CREATE INDEX goal_entries_goal_idx ON goal_entries(goal_id, id);

CREATE TABLE goal_milestones (
    goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 19),
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
    done INTEGER NOT NULL CHECK (done IN (0, 1)),
    PRIMARY KEY (goal_id, position)
) STRICT;

PRAGMA user_version = 7;
