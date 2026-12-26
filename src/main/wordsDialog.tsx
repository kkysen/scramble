import {type FC, useId, useRef, useState} from "react";
import {displayWord} from "./letters";
import type {Lexicon} from "./lexicon";
import type {GameState} from "./rules";
import {wiktionaryUrl} from "./wiktionary";

const WordList: FC<{words: readonly string[]; lexicon: Lexicon}> = ({words, lexicon}) => (
    <ul className="word-list">
        {words.map((word, row) => (
            <li key={row}>
                <span className="listed-word">{displayWord(word)}</span>
                {lexicon.checkWord(word) ? (
                    <a
                        href={wiktionaryUrl(lexicon.name, word)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Meaning of ${displayWord(word)}`}
                    >
                        Meaning
                    </a>
                ) : (
                    <span className="not-a-word">not a word</span>
                )}
            </li>
        ))}
    </ul>
);

/** A button for what the words on the board mean. The hidden ones are there too, once the game is over. */
export const WordsButton: FC<{game: GameState; lexicon: Lexicon}> = ({game, lexicon}) => {
    const {words, solution, outcome} = game;
    const dialog = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const [isOpen, setIsOpen] = useState(false);
    const showHidden = outcome !== undefined && solution.some((word, row) => word !== words[row]);
    return (
        <>
            <button
                className="look-up"
                onClick={() => {
                    setIsOpen(true);
                    dialog.current?.showModal();
                }}
            >
                Words
            </button>
            <dialog ref={dialog} className="words" aria-labelledby={titleId} onClose={() => setIsOpen(false)}>
                <h2 id={titleId}>Words</h2>
                {isOpen && (
                    <>
                        <WordList words={words} lexicon={lexicon} />
                        {showHidden && (
                            <>
                                <h3>Hidden Words</h3>
                                <WordList words={solution} lexicon={lexicon} />
                            </>
                        )}
                    </>
                )}
                <form method="dialog">
                    <button>Close</button>
                </form>
            </dialog>
        </>
    );
};
