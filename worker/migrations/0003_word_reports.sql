-- Words that players think a lexicon is wrong about. Nothing says who reported them.
CREATE TABLE word_reports (
    id INTEGER PRIMARY KEY,
    lexicon TEXT NOT NULL,
    word TEXT NOT NULL,
    -- 1 if the lexicon had it, and they think it isn't a word. 0 if it lacked it, and they think it is one.
    in_lexicon INTEGER NOT NULL CHECK (in_lexicon IN (0, 1)),
    -- Why, or what it means. It can be empty.
    note TEXT NOT NULL,
    -- Days since 1970: `date(day * 86400, 'unixepoch')` shows it.
    day INTEGER NOT NULL
) STRICT;
