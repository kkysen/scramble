import {type FC, useEffect, useMemo, useState} from "react";
import {flushSync} from "react-dom";
import {Board} from "./board";
import {AboutPar} from "./help";
import {addToHistory, finishedGame, loadHistory, type Stats} from "./history";
import {lexicons} from "./lexicons";
import {
    canUndo,
    describeScore,
    firstBoard,
    type GameState,
    giveUp,
    isSolved,
    shuffleGame,
    swap,
    tapLetter,
} from "./rules";
import {loadGame, saveGame} from "./savedGame";
import {savedSize, saveSize} from "./savedSize";
import {Select} from "./select";
import {
    continueGame,
    openSession,
    playedFor,
    type Session,
    sessionStats,
    startNext,
    statusOf,
    undoSession,
} from "./session";
import type {Answer} from "./solver";
import {fewestSwaps} from "./swaps";
import {Stopwatch} from "./time";
import {Timer} from "./timer";
import {useAnswer} from "./useAnswer";

function describeFewest({fewestMoves, isFewest, leastMoves}: Answer): string {
    if (isFewest) {
        return `${fewestMoves}`;
    }
    return leastMoves ? `${leastMoves} to ${fewestMoves}` : `${fewestMoves} or fewer`;
}

const Game: FC<{
    session: Session;
    /** Of every game like this one. */
    stats: Stats;
    /** Has counted the time played since the game last changed. */
    stopwatch: Stopwatch;
    /** Go on to the next state of the game. */
    play: (move: (game: GameState) => GameState) => void;
    startNew: () => void;
    onUndo: (() => void) | undefined;
}> = ({session, stats, stopwatch, play, startNew, onUndo}) => {
    const {lexicon, game} = session;
    const {solution, words, outcome} = game;
    const {
        wins: [best],
        average,
        numGames,
    } = stats;
    const isWord = (word: string) => lexicon.checkWord(word);
    const solved = isSolved(game, isWord);
    // It stays the same for the whole game. Other words than the hidden ones can take fewer.
    const first = firstBoard(game);
    const par = useMemo(() => fewestSwaps(first, solution), [first, solution]);
    const answer = useAnswer(lexicon, first, solution);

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
                onTap={position => play(game => tapLetter(game, position))}
                onSwap={(a, b) => play(game => swap(game, a, b))}
            />
            <div className="status" role="status">
                {statusOf(session, stats)}
                {!solved && (
                    <span className="visually-hidden">
                        {" "}
                        {words.filter(isWord).length} of {words.length} rows are words.
                    </span>
                )}
            </div>
            <div className="stats">
                <Timer time={outcome?.time ?? game.time} stopwatch={outcome ? undefined : stopwatch} />
                <button className="par" popoverTarget="about-par">
                    Par: {par}
                </button>
                {answer && <span className="fewest">Fewest possible: {describeFewest(answer)}</span>}
                {answer && (
                    <span className="solutions">
                        {!answer.countedAll && "At least "}
                        {answer.numSolutions.toLocaleString()} {answer.numSolutions === 1 ? "solution" : "solutions"}
                    </span>
                )}
            </div>
            <div className="stats">
                {best && <span className="best">Best: {describeScore(best)}</span>}
                {average && <span className="average">Average: {describeScore(average)}</span>}
                {numGames > 0 && (
                    <span className="won-of">
                        Won {stats.wins.length} of {numGames}
                    </span>
                )}
            </div>
            <div id="about-par" popover="auto">
                <AboutPar />
            </div>
            <div className="actions">
                <button onClick={startNew}>New Game</button>
                <button disabled={!onUndo} onClick={onUndo}>
                    Undo
                </button>
                <button onClick={() => play(shuffleGame)}>Shuffle</button>
                <button disabled={outcome !== undefined} onClick={() => play(giveUp)}>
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
    const [stopwatch] = useState(() => new Stopwatch());

    // The last game can still be played while a newly chosen lexicon loads.
    const loading = session?.lexicon.handle !== lexiconHandle;

    // Choosing a lexicon or a size starts a new game.
    useEffect(() => {
        let isCurrent = true;
        (async () => {
            try {
                const lexicon = await lexiconHandle.get();
                if (isCurrent) {
                    // Not inside the update, which React can run twice.
                    const time = stopwatch.take();
                    setSession(last => {
                        if (!last) {
                            return openSession(lexicon, size, loadGame(lexicon));
                        }
                        const current = playedFor(last, time);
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
    }, [lexiconHandle, size, numRetries, stopwatch]);

    // Only count the time while the game is shown.
    useEffect(() => {
        function onVisibilityChange() {
            if (document.visibilityState === "visible") {
                stopwatch.start();
                return;
            }
            if (session) {
                // Closing the page hides it first, so save the time right now.
                flushSync(() => setSession(playedFor(session, stopwatch.take())));
            }
            stopwatch.stop();
        }
        if (document.visibilityState === "visible") {
            stopwatch.start();
        }
        document.addEventListener("visibilitychange", onVisibilityChange);
        return () => document.removeEventListener("visibilitychange", onVisibilityChange);
    });

    function play(last: Session, move: (game: GameState) => GameState) {
        const current = playedFor(last, stopwatch.take());
        const next = continueGame(current, move(current.game));
        if (!current.game.outcome) {
            const finished = finishedGame(next.lexicon.name, next.game, Date.now());
            if (finished) {
                setHistory(addToHistory(finished));
            }
        }
        setSession(next);
    }

    function undoLast(last: Session) {
        const current = playedFor(last, stopwatch.take());
        const undone = undoSession(current);
        if (!undone) {
            return;
        }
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

    return (
        <>
            {session && (
                <Game
                    session={session}
                    stats={sessionStats(session, history)}
                    stopwatch={stopwatch}
                    play={move => play(session, move)}
                    startNew={() => setSession(startNext(playedFor(session, stopwatch.take()), session.lexicon, size))}
                    onUndo={undoSession(session) && (() => undoLast(session))}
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
