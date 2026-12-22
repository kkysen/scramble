import {type FC, useEffect, useState} from "react";
import {Board} from "./board";
import type {Lexicon} from "./lexicon";
import {lexicons} from "./lexicons";
import {type GameState, isSolved, showSolution, shuffleGame, startGame, swap, tapLetter, undo} from "./rules";
import {loadGame, saveGame} from "./savedGame";
import {savedSize, saveSize} from "./savedSize";
import {Select} from "./select";

interface Playing {
    readonly lexicon: Lexicon;
    readonly game: GameState;
}

/** The largest size, up to this one, that the lexicon has words for. */
function playableSize(lexicon: Lexicon, size: number): number {
    return Math.min(size, lexicon.consecutiveLengths().length);
}

function play(lexicon: Lexicon, size: number): Playing {
    return {lexicon, game: startGame(lexicon.randomWords(playableSize(lexicon, size)))};
}

/** Go on with the saved game if it's of this lexicon and size, and isn't over. Otherwise, start a new one. */
function resume(lexicon: Lexicon, size: number): Playing {
    const game = loadGame(lexicon);
    if (game?.words.length === playableSize(lexicon, size) && !isSolved(game, word => lexicon.checkWord(word))) {
        return {lexicon, game};
    }
    return play(lexicon, size);
}

function statusOf({numMoves, showingSolution}: GameState, solved: boolean): string {
    const moves = `${numMoves} ${numMoves === 1 ? "move" : "moves"}`;
    if (showingSolution) {
        return `Gave up in ${moves}`;
    }
    if (solved) {
        return `You won in ${moves}!`;
    }
    return numMoves === 0 ? "Swap letters until every row is a word." : moves;
}

const Game: FC<
    Playing & {
        setGame: (game: GameState) => void;
        startNew: () => void;
    }
> = ({lexicon, game, setGame, startNew}) => {
    const {solution, words, showingSolution} = game;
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
                setGame(undo(game));
            }
        }
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [game, setGame]);

    return (
        <>
            <Board
                game={game}
                isWord={isWord}
                won={solved && !showingSolution}
                onTap={position => setGame(tapLetter(game, position))}
                onSwap={(a, b) => setGame(swap(game, a, b))}
            />
            <div className="status" role="status">
                {statusOf(game, solved)}
                {!solved && (
                    <span className="visually-hidden">
                        {" "}
                        {words.filter(isWord).length} of {words.length} rows are words.
                    </span>
                )}
            </div>
            <div className="actions">
                <button onClick={startNew}>New Game</button>
                <button disabled={game.steps.length === 0} onClick={() => setGame(undo(game))}>
                    Undo
                </button>
                <button onClick={() => setGame(shuffleGame(game))}>Shuffle</button>
                <button disabled={solved} onClick={() => setGame(showSolution(game))}>
                    Give Up
                </button>
            </div>
        </>
    );
};

export const Games: FC = () => {
    const [lexiconHandle, setLexiconHandle] = useState(() => lexicons.default());
    const [size, setSize] = useState(savedSize);
    const [playing, setPlaying] = useState<Playing | undefined>();
    const [failed, setFailed] = useState(false);
    const [numRetries, setNumRetries] = useState(0);

    // The last game can still be played while a newly chosen lexicon loads.
    const loading = playing?.lexicon.handle !== lexiconHandle;

    // Choosing a lexicon or a size starts a new game.
    useEffect(() => {
        let isCurrent = true;
        (async () => {
            try {
                const lexicon = await lexiconHandle.get();
                if (isCurrent) {
                    setPlaying(resume(lexicon, size));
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

    return (
        <>
            {playing && (
                <Game
                    {...playing}
                    setGame={game => setPlaying({...playing, game})}
                    startNew={() => setPlaying(play(playing.lexicon, size))}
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
                {playing && !loading && (
                    <Select
                        label="Size"
                        options={playing.lexicon.consecutiveLengths().map(e => ({value: `${e}`, label: `${e}`}))}
                        value={`${playing.game.words.length}`}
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
