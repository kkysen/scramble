CREATE TABLE players (
    -- Never reused, so that a deleted player's results can't become someone else's.
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    public_id TEXT NOT NULL UNIQUE,
    -- The SHA-256 of the secret, in hex.
    secret_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    -- Tells players with the same name apart, in the order they joined.
    -- Names that differ by case are different names.
    number INTEGER NOT NULL CHECK (number >= 1),
    -- Set by hand, to hide a rude name from others.
    hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
    UNIQUE (name, number)
) STRICT;

CREATE TABLE results (
    player_id INTEGER NOT NULL REFERENCES players (id),
    -- Days since 1970: `date(day * 86400, 'unixepoch')` shows it.
    day INTEGER NOT NULL,
    -- 0 is given up.
    won INTEGER NOT NULL CHECK (won IN (0, 1)),
    num_moves INTEGER NOT NULL CHECK (num_moves >= 0),
    -- In milliseconds.
    time INTEGER NOT NULL CHECK (time >= 0),
    -- How many days in a row were won, up to this one.
    streak INTEGER NOT NULL CHECK (streak >= won),
    PRIMARY KEY (player_id, day)
) STRICT, WITHOUT ROWID;

-- The order of the ranking, in whole seconds, so that only the rows shown are read.
CREATE INDEX results_ranking ON results (day, num_moves, time / 1000, player_id) WHERE won = 1;

-- Totals, so that reading them doesn't read every result.
-- Only the triggers below change them, along with the results they count.
CREATE TABLE days (
    day INTEGER PRIMARY KEY,
    won INTEGER NOT NULL,
    gave_up INTEGER NOT NULL,
    -- The sums of only the wins.
    num_moves INTEGER NOT NULL,
    time INTEGER NOT NULL
) STRICT;

CREATE TABLE all_time (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    won INTEGER NOT NULL
) STRICT;

INSERT INTO all_time (id, won) VALUES (1, 0);

CREATE TRIGGER results_added AFTER INSERT ON results
BEGIN
    INSERT INTO days (day, won, gave_up, num_moves, time)
    VALUES (NEW.day, NEW.won, 1 - NEW.won, NEW.won * NEW.num_moves, NEW.won * NEW.time)
    ON CONFLICT (day) DO UPDATE SET
        won = won + excluded.won,
        gave_up = gave_up + excluded.gave_up,
        num_moves = num_moves + excluded.num_moves,
        time = time + excluded.time;
    UPDATE all_time SET won = won + NEW.won WHERE NEW.won = 1;
END;

CREATE TRIGGER results_deleted AFTER DELETE ON results
BEGIN
    UPDATE days SET
        won = won - OLD.won,
        gave_up = gave_up - (1 - OLD.won),
        num_moves = num_moves - OLD.won * OLD.num_moves,
        time = time - OLD.won * OLD.time
    WHERE day = OLD.day;
    UPDATE all_time SET won = won - OLD.won WHERE OLD.won = 1;
END;
