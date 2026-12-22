import {type FC, useEffect, useState} from "react";
import {Board} from "./board";
import {addToHistory, finishedGame, loadHistory, winningScores} from "./history";
import type {Lexicon} from "./lexicon";
import {lexicons} from "./lexicons";
import {
    canUndo,
    checkWin,
    countMoves,
    type GameState,
    giveUp,
    isSolved,
    shuffleGame,
    startGame,
    swap,
    tapLetter,
    undo,
} from "./rules";
import {loadGame, saveGame} from "./savedGame";
import {savedSize, saveSize} from "./savedSize";
import {Select} from "./select";

interface Playing {
    readonly lexicon: Lexicon;
    /** The size chosen for it, which can be more than the lexicon has words for. */
    readonly size: number;
    readonly game: GameState;
}

interface Session extends Playing {
    /** The game before this one, which Undo can go back to until this one's first swap. */
    readonly previous: Playing | undefined;
}

/** The largest size, up to this one, that the lexicon has words for. */
function playableSize(lexicon: Lexicon, size: number): number {
    return Math.min(size, lexicon.consecutiveLengths().length);
}

/** `game`, ended if its board is all words. */
function checked(lexicon: Lexicon, game: GameState): GameState {
    return checkWin(game, word => lexicon.checkWord(word));
}

function play(lexicon: Lexicon, size: number): Playing {
    const game = startGame(lexicon.randomWords(playableSize(lexicon, size)));
    return {lexicon, size, game: checked(lexicon, game)};
}

/** Go on with the saved game if it's of this lexicon and size. Otherwise, start a new one. */
function resume(lexicon: Lexicon, size: number): Playing {
    const game = loadGame(lexicon);
    if (game?.words.length === playableSize(lexicon, size)) {
        return {lexicon, size, game: checked(lexicon, game)};
    }
    return play(lexicon, size);
}

/** Replace a game with a new one, keeping it to go back to. */
function startAfter({lexicon, size, game}: Playing, next: Playing): Session {
    // So that going back to it doesn't animate its last swap again.
    const previous = {lexicon, size, game: {...game, selected: undefined, lastSwap: undefined}};
    return {...next, previous};
}

/** `scores` are those of every win like this one, itself included, best first. */
function statusOf({numMoves, outcome}: GameState, scores: readonly number[]): string {
    const score = outcome?.numMoves ?? numMoves;
    const moves = countMoves(score);
    switch (outcome?.result) {
        case "gaveUp":
            return `Gave up in ${moves}`;
        case "won": {
            // The first win has nothing to beat, and a tie doesn't beat it.
            const [best, second] = scores;
            const isNewBest = second !== undefined && score === best && score < second;
            return `You won in ${moves}!${isNewBest ? " New best!" : ""}`;
        }
        case undefined:
            return score === 0 ? "Swap letters until every row is a word." : moves;
    }
}

const Game: FC<
    Pick<Playing, "lexicon" | "game"> & {
        /** The scores of every win with this lexicon and size, best first. */
        scores: readonly number[];
        setGame: (game: GameState) => void;
        startNew: () => void;
        /** Go back to the previous game, if there is one. */
        restore: (() => void) | undefined;
    }
> = ({lexicon, game, scores, setGame, startNew, restore}) => {
    const {solution, words, outcome} = game;
    const isWord = (word: string) => lexicon.checkWord(word);
    const solved = isSolved(game, isWord);
    // Shuffles of this game are undone before going back to the previous one.
    const onUndo = canUndo(game) ? () => setGame(undo(game)) : restore;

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
                {statusOf(game, scores)}
                {!solved && (
                    <span className="visually-hidden">
                        {" "}
                        {words.filter(isWord).length} of {words.length} rows are words.
                    </span>
                )}
            </div>
            <div className="best">{scores[0] !== undefined && `Best: ${countMoves(scores[0])}`}</div>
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
                            return {...resume(lexicon, size), previous: undefined};
                        }
                        // Undo restores a game along with its lexicon and size, so don't start one over it.
                        if (current.lexicon.handle === lexiconHandle && current.size === size) {
                            return current;
                        }
                        return startAfter(current, play(lexicon, size));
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

    function setGame(current: Session, next: GameState) {
        const game = checked(current.lexicon, next);
        if (!current.game.outcome) {
            const finished = finishedGame(current.lexicon.name, game, Date.now());
            if (finished) {
                setHistory(addToHistory(finished));
            }
        }
        // The first swap drops the previous game, but shuffles don't.
        const isSwap = game.steps.length > current.game.steps.length && game.steps.at(-1)?.swap !== undefined;
        const previous = isSwap ? undefined : current.previous;
        setSession({...current, game, previous});
    }

    function restore(previous: Playing) {
        const {lexicon, size} = previous;
        setSession({...previous, previous: undefined});
        setLexiconHandle(lexicons.tryGet(lexicon.name));
        setFailed(false);
        setSize(size);
        saveSize(size);
        lexicons.tryUpdateDefault(lexicon);
    }

    const previous = session?.previous;

    return (
        <>
            {session && (
                <Game
                    lexicon={session.lexicon}
                    game={session.game}
                    scores={winningScores(history, session.lexicon.name, session.game.words.length)}
                    setGame={game => setGame(session, game)}
                    startNew={() => setSession(startAfter(session, play(session.lexicon, size)))}
                    restore={previous && (() => restore(previous))}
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
