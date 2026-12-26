import {type FC, useEffect, useMemo, useState} from "react";
import {createPortal} from "react-dom";
import {Board} from "./board";
import {describeResult, describeStreak} from "./daily";
import {AboutPar} from "./help";
import {describeCount} from "./describeCount";
import type {FinishedGame, Stats} from "./history";
import {LeaderboardButton} from "./leaderboardDialog";
import type {Lexicon} from "./lexicon";
import {lexicons} from "./lexicons";
import {LoadFailed} from "./loadFailed";
import {beginRanked, nextRanked} from "./rankedGames";
import {canUndo, describeScore, firstBoard, type GameState, giveUp, isSolved, swap, tapLetter} from "./rules";
import {loadGame, saveSession} from "./savedGame";
import {savedSize, saveSize} from "./savedSize";
import {Select} from "./select";
import {Share} from "./share";
import {
    openSession,
    playableSize,
    playedFor,
    type Session,
    sessionStats,
    shuffleSession,
    startNext,
    statusOf,
    undoSession,
} from "./session";
import type {Answer} from "./solver";
import {fewestSwaps} from "./swaps";
import type {Stopwatch} from "./time";
import {Timer} from "./timer";
import {useAnswer} from "./useAnswer";
import {useSession} from "./useSession";

function describeFewest({fewestMoves, isFewest, leastMoves}: Answer): string {
    if (isFewest) {
        return `${fewestMoves}`;
    }
    return leastMoves ? `${leastMoves} to ${fewestMoves}` : `${fewestMoves} or fewer`;
}

export const Game: FC<{
    session: Session;
    /** Of every game like this one. */
    stats: Stats;
    /** How many daily puzzles in a row were won, if this is one. */
    streak?: number;
    /** Has counted the time played since the game last changed. */
    stopwatch: Stopwatch;
    /** Go on to the next state of the game. */
    play: (move: (game: GameState) => GameState) => void;
    /** A daily puzzle has no next one until tomorrow. */
    startNew: (() => void) | undefined;
    onUndo: (() => void) | undefined;
    onReset: () => void;
}> = ({session, stats, streak = 0, stopwatch, play, startNew, onUndo, onReset}) => {
    const {lexicon, game, daily} = session;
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
        saveSession(session);
    }, [session]);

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
                {answer && <span className="fewest">Min: {describeFewest(answer)}</span>}
                {answer && <span className="solutions">{describeCount(answer)}</span>}
            </div>
            <div className="stats">
                {daily !== undefined && <span className="streak">{describeStreak(streak)}</span>}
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
                {startNew && <button onClick={startNew}>New Game</button>}
                {daily !== undefined && outcome && (
                    <Share
                        text={describeResult(
                            daily,
                            outcome,
                            answer,
                            streak,
                            `${location.origin}${import.meta.env.BASE_URL}`,
                        )}
                    />
                )}
                <button disabled={!onUndo} onClick={onUndo}>
                    Undo
                </button>
                <button disabled={game.steps.length === 0} onClick={onReset}>
                    Reset
                </button>
                <button onClick={() => play(game => shuffleSession(session, game))}>Shuffle</button>
                <button disabled={outcome !== undefined} onClick={() => play(giveUp)}>
                    Give Up
                </button>
            </div>
        </>
    );
};

/** The next game that counts for the leaderboard, if there is one. */
function nextDealt(lexicon: Lexicon, size: number) {
    return nextRanked(lexicon, playableSize(lexicon, size));
}

export const Games: FC<{
    /** Where to put what goes next to the modes. */
    bar: HTMLElement | null;
    history: readonly FinishedGame[];
    setHistory: (history: readonly FinishedGame[]) => void;
}> = ({bar, history, setHistory}) => {
    const [lexiconHandle, setLexiconHandle] = useState(() => lexicons.default());
    const [size, setSize] = useState(savedSize);
    const [failed, setFailed] = useState(false);
    const [numRetries, setNumRetries] = useState(0);
    const {session, setSession, stopwatch, play, undo, reset} = useSession(setHistory);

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
                            return openSession(lexicon, size, loadGame(lexicon), nextDealt(lexicon, size));
                        }
                        const current = playedFor(last, time);
                        // Undo restores a game along with its lexicon and size, so don't start one over it.
                        if (current.lexicon.handle === lexiconHandle && current.size === size) {
                            return current;
                        }
                        return startNext(current, lexicon, size, nextDealt(lexicon, size));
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
    }, [lexiconHandle, size, numRetries, setSession, stopwatch]);

    // Tell the leaderboard which game this is, and get the ones after it ahead of time.
    const kindLexicon = session?.lexicon.name;
    const kindSize = session?.game.solution.length;
    const number = session?.game.ranked?.number ?? 0;
    useEffect(() => {
        if (kindLexicon !== undefined && kindSize !== undefined) {
            void beginRanked({lexicon: kindLexicon, size: kindSize}, number);
        }
    }, [kindLexicon, kindSize, number]);

    function undoLast(last: Session) {
        const undone = undo(last);
        if (undone && !canUndo(last.game)) {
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
            {bar &&
                session &&
                kindLexicon !== undefined &&
                kindSize !== undefined &&
                createPortal(
                    <LeaderboardButton
                        shown={{
                            kind: {lexicon: kindLexicon, size: kindSize},
                            isRanked: session.game.ranked !== undefined,
                        }}
                    />,
                    bar,
                )}
            {session && (
                <Game
                    session={session}
                    stats={sessionStats(session, history)}
                    stopwatch={stopwatch}
                    play={move => play(session, move)}
                    startNew={() => {
                        const {lexicon} = session;
                        const current = playedFor(session, stopwatch.take());
                        setSession(startNext(current, lexicon, size, nextDealt(lexicon, size)));
                    }}
                    onUndo={undoSession(session) && (() => undoLast(session))}
                    onReset={() => reset(session)}
                />
            )}
            {loading && !failed && <div role="status">Loading...</div>}
            {failed && (
                <LoadFailed
                    onRetry={() => {
                        setFailed(false);
                        setNumRetries(numRetries + 1);
                    }}
                />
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
