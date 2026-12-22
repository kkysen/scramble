import {type FC, useEffect, useState} from "react";
import {Board} from "./board";
import type {Lexicon} from "./lexicon";
import {lexicons} from "./lexicons";
import {type GameState, isSolved, showSolution, shuffleGame, startGame, swap, tapLetter} from "./rules";
import {savedSize, saveSize} from "./savedSize";
import {Select} from "./select";

interface Playing {
    readonly lexicon: Lexicon;
    readonly game: GameState;
}

/** Start a game of this size, or of the largest one that the lexicon has words for. */
function play(lexicon: Lexicon, size: number): Playing {
    const maxSize = lexicon.consecutiveLengths().length;
    return {lexicon, game: startGame(lexicon.randomWords(Math.min(size, maxSize)))};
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
                <button onClick={() => setGame(shuffleGame(game))}>Shuffle</button>
                <button disabled={solved} onClick={() => setGame(showSolution(game))}>
                    Show Solution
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
                    setPlaying(play(lexicon, size));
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
