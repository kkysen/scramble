import {type FC, useEffect, useState} from "react";
import {Board} from "./board";
import {addToHistory, finishedGame, loadHistory} from "./history";
import {lexicons} from "./lexicons";
import {canUndo, countMoves, type GameState, giveUp, isSolved, shuffleGame, swap, tapLetter} from "./rules";
import {loadGame, saveGame} from "./savedGame";
import {savedSize, saveSize} from "./savedSize";
import {Select} from "./select";
import {bestScore, continueGame, openSession, type Session, startNext, statusOf, undoSession} from "./session";

const Game: FC<{
    session: Session;
    /** How the game is going. */
    status: string;
    /** The fewest moves of any win like this one, if there has been one. */
    best: number | undefined;
    setGame: (game: GameState) => void;
    startNew: () => void;
    onUndo: (() => void) | undefined;
}> = ({session: {lexicon, game}, status, best, setGame, startNew, onUndo}) => {
    const {solution, words, outcome} = game;
    const isWord = (word: string) => lexicon.checkWord(word);
    const solved = isSolved(game, isWord);

    useEffect(() => {
        console.log(solution.join("\n"));
    }, [solution]);

    useEffect(() => {
        saveGame(lexicon, game);
    }, [lexicon, game]);

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key === "z") {
                event.preventDefault();
                onUndo?.();
            }
        }
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    });

    return (
        <>
            <Board
                game={game}
                isWord={isWord}
                won={solved && outcome?.result === "won"}
                onTap={position => setGame(tapLetter(game, position))}
                onSwap={(a, b) => setGame(swap(game, a, b))}
            />
            <div className="status" role="status">
                {status}
                {!solved && (
                    <span className="visually-hidden">
                        {" "}
                        {words.filter(isWord).length} of {words.length} rows are words.
                    </span>
                )}
            </div>
            <div className="best">{best !== undefined && `Best: ${countMoves(best)}`}</div>
            <div className="actions">
                <button onClick={startNew}>New Game</button>
                <button disabled={!onUndo} onClick={onUndo}>
                    Undo
                </button>
                <button onClick={() => setGame(shuffleGame(game))}>Shuffle</button>
                <button disabled={outcome !== undefined} onClick={() => setGame(giveUp(game))}>
                    Give Up
                </button>
            </div>
        </>
    );
};

export const Games: FC = () => {
    const [lexiconHandle, setLexiconHandle] = useState(() => lexicons.default());
    const [size, setSize] = useState(savedSize);
    const [session, setSession] = useState<Session | undefined>();
    const [history, setHistory] = useState(loadHistory);
    const [failed, setFailed] = useState(false);
    const [numRetries, setNumRetries] = useState(0);

    // The last game can still be played while a newly chosen lexicon loads.
    const loading = session?.lexicon.handle !== lexiconHandle;

    // Choosing a lexicon or a size starts a new game.
    useEffect(() => {
        let isCurrent = true;
        (async () => {
            try {
                const lexicon = await lexiconHandle.get();
                if (isCurrent) {
                    setSession(current => {
                        if (!current) {
                            return openSession(lexicon, size, loadGame(lexicon));
                        }
                        // Undo restores a game along with its lexicon and size, so don't start one over it.
                        if (current.lexicon.handle === lexiconHandle && current.size === size) {
                            return current;
                        }
                        return startNext(current, lexicon, size);
                    });
                    lexicons.tryUpdateDefault(lexicon);
                }
            } catch (e) {
                console.error(e);
                if (isCurrent) {
                    setFailed(true);
                }
            }
        })();
        return () => {
            // Something else was chosen, so ignore this one if it finishes later.
            isCurrent = false;
        };
    }, [lexiconHandle, size, numRetries]);

    function setGame(current: Session, game: GameState) {
        const next = continueGame(current, game);
        if (!current.game.outcome) {
            const finished = finishedGame(next.lexicon.name, next.game, Date.now());
            if (finished) {
                setHistory(addToHistory(finished));
            }
        }
        setSession(next);
    }

    function undoTo(current: Session, undone: Session) {
        setSession(undone);
        if (!canUndo(current.game)) {
            // It's the previous game, which can have another lexicon and size.
            const {lexicon, size} = undone;
            setLexiconHandle(lexicons.tryGet(lexicon.name));
            setFailed(false);
            setSize(size);
            saveSize(size);
            lexicons.tryUpdateDefault(lexicon);
        }
    }

    const undone = session && undoSession(session);

    return (
        <>
            {session && (
                <Game
                    session={session}
                    status={statusOf(session, history)}
                    best={bestScore(session, history)}
                    setGame={game => setGame(session, game)}
                    startNew={() => setSession(startNext(session, session.lexicon, size))}
                    onUndo={undone && (() => undoTo(session, undone))}
                />
            )}
            {loading && !failed && <div role="status">Loading...</div>}
            {failed && (
                <div role="alert">
                    This lexicon failed to load.{" "}
                    <button
                        onClick={() => {
                            setFailed(false);
                            setNumRetries(numRetries + 1);
                        }}
                    >
                        Try Again
                    </button>
                </div>
            )}
            <div className="options">
                <Select
                    label="Lexicon"
                    options={[...lexicons].map(e => ({value: e.name, label: e.label()}))}
                    value={lexiconHandle.name}
                    onChange={name => {
                        setLexiconHandle(lexicons.tryGet(name));
                        setFailed(false);
                    }}
                />
                {session && !loading && (
                    <Select
                        label="Size"
                        options={session.lexicon.consecutiveLengths().map(e => ({value: `${e}`, label: `${e}`}))}
                        value={`${session.game.words.length}`}
                        onChange={value => {
                            const size = parseInt(value);
                            setSize(size);
                            saveSize(size);
                        }}
                    />
                )}
            </div>
        </>
    );
};
