import {type FC, useRef} from "react";

/** What the numbers to compare your moves with mean. */
export const AboutPar: FC = () => (
    <>
        <p>
            <b>Par</b> is the fewest swaps that turn the first board into the hidden words. You can beat it, since other
            words count too, and some can be closer.
        </p>
        <p>
            <b>Min</b> is the fewest swaps to any words in the lexicon, so you can't beat it. On big boards, there isn't
            time to check them all, so "20 to 25" means that 25 swaps are enough, and fewer than 20 never are.
        </p>
    </>
);

/** The instructions, behind a button. */
export const Help: FC = () => {
    const dialog = useRef<HTMLDialogElement>(null);
    return (
        <>
            <button className="round" aria-label="How to play" onClick={() => dialog.current?.showModal()}>
                ?
            </button>
            <dialog ref={dialog} aria-labelledby="help-title">
                <h2 id="help-title">How to Play</h2>
                <p>Swap letters until every row is a word. Any words in the lexicon count.</p>
                <ul>
                    <li>Drag a letter onto another one, or tap one and then the other.</li>
                    <li>
                        On a keyboard, move with the arrow keys, and pick letters with Enter or Space. Ctrl+Z is Undo.
                    </li>
                    <li>A row changes color once it's a word.</li>
                    <li>A shuffle costs a move, like a swap does.</li>
                    <li>
                        Undo takes back a shuffle and its move, or a new game before its first swap. Shuffling again
                        then gives the same board.
                    </li>
                    <li>Once a game ends, Undo steps back through all of it, but your score stays.</li>
                    <li>
                        Your best score is your fewest moves to win with the same lexicon and size, and then your
                        fastest time. Your average is of your wins, not games you gave up on. The timer stops while the
                        game is hidden.
                    </li>
                    <li>
                        The daily puzzle is the same for everyone, and there's a new one at midnight. Win one every day
                        to keep your streak. Giving up breaks it. In free play, you can play as many games as you like.
                    </li>
                    <li>
                        The leaderboard ranks each daily puzzle by fewest moves, and then fastest time. All-time ones
                        rank the daily puzzles, and free play for each lexicon and size, by best score, most solved,
                        average, or win rate. Skipping a game there counts as not solving it. Nothing about you is sent
                        unless you join.
                    </li>
                    <li>
                        The clock button shows your past games and their boards, which are kept in this browser. You can
                        sort them by fewest moves or fastest time, and export them to a file to import on another
                        device.
                    </li>
                    <li>
                        The lexicon is the word list. In free play, pick another one, or another size, to start a new
                        game.
                    </li>
                </ul>
                <h3>Par</h3>
                <AboutPar />
                <form method="dialog">
                    <button>Close</button>
                </form>
            </dialog>
        </>
    );
};
