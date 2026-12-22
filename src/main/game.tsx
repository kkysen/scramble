import {type FC, useEffect, useState} from "react";
import {Board} from "./board";
import type {Lexicon} from "./lexicon";
import {type LexiconHandle, lexicons} from "./lexicons";
import {type GameState, isSolved, showSolution, shuffleGame, startGame, tapLetter} from "./rules";
import {Select} from "./select";

interface GameOptions {
    lexicon: Lexicon;
    size: number;
}

const Game: FC<{
    lexicon: Lexicon;
    game: GameState;
    setGame: (game: GameState) => void;
}> = ({lexicon, game, setGame}) => {
    const {solution, numMoves, showingSolution} = game;
    const isWord = (word: string) => lexicon.checkWord(word);

    useEffect(() => {
        console.log(solution.join("\n"));
    }, [solution]);

    return (
        <div>
            <Board game={game} isWord={isWord} onTap={position => setGame(tapLetter(game, position))} />
            <div>
                {showingSolution ? "Gave Up In " : ""}
                {numMoves} Moves
            </div>
            <div>
                {showingSolution && "Done!"}
                {!showingSolution && isSolved(game, isWord) && "You Won!"}
                {!showingSolution && !isSolved(game, isWord) && (
                    <button onClick={() => setGame(showSolution(game))}>Show Solution</button>
                )}
            </div>
            <div>
                <button onClick={() => setGame(shuffleGame(game))}>Shuffle</button>
            </div>
        </div>
    );
};

interface StartGameOptions {
    readonly again: boolean;
    readonly lexiconHandle: LexiconHandle;
    readonly size?: number;
}

const NewGameChooser: FC<{
    options: GameOptions | undefined;
    setOptions: (options: GameOptions) => void;
}> = ({options, setOptions}) => {
    const starting = ((): StartGameOptions => {
        if (options) {
            return {
                again: true,
                ...options,
                lexiconHandle: options.lexicon.handle,
            };
        } else {
            return {
                again: false,
                lexiconHandle: lexicons.default(),
            };
        }
    })();

    const [lexiconHandle, setLexiconHandle] = useState(starting.lexiconHandle);
    const [loaded, setLoaded] = useState(starting.lexiconHandle.getCached());
    const [failed, setFailed] = useState(false);
    const [numRetries, setNumRetries] = useState(0);
    const [size, setSize] = useState(starting.size);

    // The last loaded lexicon stays in `loaded` while a newly chosen one loads, but it can't be played anymore.
    const lexicon = loaded?.handle === lexiconHandle ? loaded : undefined;

    useEffect(() => {
        let isCurrent = true;
        (async () => {
            try {
                const newLexicon = await lexiconHandle.get();
                if (isCurrent) {
                    setLoaded(newLexicon);
                }
            } catch (e) {
                console.error(e);
                if (isCurrent) {
                    setFailed(true);
                }
            }
        })();
        return () => {
            // Another lexicon was chosen, so ignore this one if it finishes later.
            isCurrent = false;
        };
    }, [lexiconHandle, numRetries]);

    useEffect(() => {
        if (lexicon) {
            lexicons.tryUpdateDefault(lexicon);
        }
    }, [lexicon]);

    return (
        <div>
            <button
                disabled={!(lexicon && size !== undefined)}
                onClick={() => {
                    if (lexicon && size !== undefined) {
                        setOptions({lexicon, size});
                    } else {
                        throw new Error(`impossible`);
                    }
                }}
            >
                {`Play${starting.again ? " Again" : ""}!`}
            </button>
            <br />
            <Select
                label="Lexicon"
                options={[...lexicons].map(e => ({value: e.name, label: e.label()}))}
                value={lexiconHandle.name}
                onChange={name => {
                    setLexiconHandle(lexicons.tryGet(name));
                    setFailed(false);
                    // so that an old chosen size doesn't go chosen with a wrong lexicon
                    setSize(undefined);
                }}
            />
            {!lexicon && !failed && <div role="status">Loading...</div>}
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
            {lexicon && (
                <Select
                    label="Size"
                    options={lexicon.consecutiveLengths().map(e => ({value: `${e}`, label: `${e}`}))}
                    value={size?.toString()}
                    onChange={size => setSize(parseInt(size))}
                />
            )}
        </div>
    );
};

export const Games: FC = () => {
    const [options, setOptions] = useState<GameOptions | undefined>();
    const [game, setGame] = useState<GameState | undefined>();
    return (
        <div>
            {options && game && <Game lexicon={options.lexicon} game={game} setGame={setGame} />}
            <NewGameChooser
                options={options}
                setOptions={options => {
                    setOptions(options);
                    setGame(startGame(options.lexicon.randomWords(options.size)));
                }}
            />
        </div>
    );
};
