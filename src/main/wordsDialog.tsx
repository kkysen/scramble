import {type FC, useId, useRef, useState} from "react";
import {displayWord} from "./letters";
import type {Lexicon} from "./lexicon";
import {ReportWord} from "./reportWord";
import type {GameState} from "./rules";
import {wiktionaryUrl} from "./wiktionary";

const WordList: FC<{
    words: readonly string[];
    lexicon: Lexicon;
    onReport: (word: string) => void;
}> = ({words, lexicon, onReport}) => (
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
                <button aria-label={`Report ${displayWord(word)}`} onClick={() => onReport(word)}>
                    Report
                </button>
            </li>
        ))}
    </ul>
);

const Contents: FC<{game: GameState; lexicon: Lexicon}> = ({game: {words, solution, outcome}, lexicon}) => {
    const [text, setText] = useState("");
    const noteInput = useRef<HTMLInputElement>(null);
    const showHidden = outcome !== undefined && solution.some((word, row) => word !== words[row]);

    function report(word: string) {
        setText(displayWord(word));
        // This scrolls to it too.
        noteInput.current?.focus();
    }

    return (
        <>
            <WordList words={words} lexicon={lexicon} onReport={report} />
            {showHidden && (
                <>
                    <h3>Hidden Words</h3>
                    <WordList words={solution} lexicon={lexicon} onReport={report} />
                </>
            )}
            <h3>Report a Word</h3>
            <p>Is a word here not a real one, or is a real one missing? Any word works, not just the ones above.</p>
            <ReportWord lexicon={lexicon} text={text} setText={setText} noteInput={noteInput} />
        </>
    );
};

/**
 * A button for what the words on the board mean, and to report ones that the lexicon is wrong about.
 * The hidden ones are there too, once the game is over.
 */
export const WordsButton: FC<{game: GameState; lexicon: Lexicon}> = ({game, lexicon}) => {
    const dialog = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const [isOpen, setIsOpen] = useState(false);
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
                {isOpen && <Contents game={game} lexicon={lexicon} />}
                <form method="dialog">
                    <button>Close</button>
                </form>
            </dialog>
        </>
    );
};
