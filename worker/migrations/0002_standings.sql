-- The games of free play, dealt here so that players can't make up easy ones.
CREATE TABLE free_games (
    player_id INTEGER NOT NULL REFERENCES players (id),
    lexicon TEXT NOT NULL,
    size INTEGER NOT NULL,
    -- Counts up from 1, for each player, lexicon, and size.
    number INTEGER NOT NULL CHECK (number >= 1),
    -- These two are what it takes to play it again. They're dropped once it's finished.
    seed TEXT,
    -- The hidden words, with a space between them.
    solution TEXT,
    -- These three are null until it's finished. 0 is given up.
    won INTEGER CHECK (won IN (0, 1)),
    num_moves INTEGER CHECK (num_moves >= 0),
    -- In milliseconds.
    time INTEGER CHECK (time >= 0),
    PRIMARY KEY (player_id, lexicon, size, number)
) STRICT, WITHOUT ROWID;

-- The all-time totals of each player, for each lexicon and size.
-- Those of the daily puzzle have an empty lexicon and size 0.
CREATE TABLE standings (
    player_id INTEGER NOT NULL REFERENCES players (id),
    lexicon TEXT NOT NULL,
    size INTEGER NOT NULL,
    -- The number of the last game dealt, and of the last one begun.
    dealt INTEGER NOT NULL DEFAULT 0,
    begun INTEGER NOT NULL DEFAULT 0 CHECK (begun <= dealt),
    -- 1 while the last game begun isn't finished. Any earlier one that isn't was abandoned, which counts as played.
    open INTEGER NOT NULL DEFAULT 0 CHECK (open IN (0, 1)),
    played INTEGER NOT NULL GENERATED ALWAYS AS (begun - open) VIRTUAL,
    won INTEGER NOT NULL DEFAULT 0,
    -- The sums of only the wins.
    num_moves INTEGER NOT NULL DEFAULT 0,
    time INTEGER NOT NULL DEFAULT 0,
    -- The best win, or null if there are none.
    best_moves INTEGER,
    best_time INTEGER,
    PRIMARY KEY (player_id, lexicon, size)
) STRICT, WITHOUT ROWID;

CREATE INDEX standings_kind ON standings (lexicon, size);

-- Only `begun` and `open` change outside of the triggers below, when a game begins.
CREATE TRIGGER free_games_dealt AFTER INSERT ON free_games
BEGIN
    UPDATE standings SET dealt = NEW.number
    WHERE player_id = NEW.player_id AND lexicon = NEW.lexicon AND size = NEW.size;
END;

CREATE TRIGGER free_games_finished AFTER UPDATE OF won ON free_games WHEN OLD.won IS NULL AND NEW.won IS NOT NULL
BEGIN
    UPDATE standings SET
        open = iif(NEW.number >= begun, 0, open),
        begun = max(begun, NEW.number),
        won = won + NEW.won,
        num_moves = num_moves + NEW.won * NEW.num_moves,
        time = time + NEW.won * NEW.time
    WHERE player_id = NEW.player_id AND lexicon = NEW.lexicon AND size = NEW.size;
    UPDATE standings SET best_moves = NEW.num_moves, best_time = NEW.time
    WHERE player_id = NEW.player_id AND lexicon = NEW.lexicon AND size = NEW.size AND NEW.won = 1
        AND (best_moves IS NULL OR (NEW.num_moves, NEW.time) < (best_moves, best_time));
END;

CREATE TRIGGER results_ranked AFTER INSERT ON results
BEGIN
    INSERT INTO standings (player_id, lexicon, size, dealt, begun, won, num_moves, time)
    VALUES (NEW.player_id, '', 0, 1, 1, NEW.won, NEW.won * NEW.num_moves, NEW.won * NEW.time)
    ON CONFLICT (player_id, lexicon, size) DO UPDATE SET
        dealt = dealt + 1,
        begun = begun + 1,
        won = won + excluded.won,
        num_moves = num_moves + excluded.num_moves,
        time = time + excluded.time;
    UPDATE standings SET best_moves = NEW.num_moves, best_time = NEW.time
    WHERE player_id = NEW.player_id AND lexicon = '' AND size = 0 AND NEW.won = 1
        AND (best_moves IS NULL OR (NEW.num_moves, NEW.time) < (best_moves, best_time));
END;

-- The daily results from before this.
INSERT INTO standings (player_id, lexicon, size, dealt, begun, won, num_moves, time, best_moves, best_time)
SELECT player_id, '', 0, count(*), count(*), sum(won), sum(won * num_moves), sum(won * time),
    (SELECT num_moves FROM results AS best WHERE best.player_id = results.player_id AND won = 1
        ORDER BY num_moves, time LIMIT 1),
    (SELECT time FROM results AS best WHERE best.player_id = results.player_id AND won = 1
        ORDER BY num_moves, time LIMIT 1)
FROM results GROUP BY player_id;
