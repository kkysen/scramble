import {type FC, useRef} from "react";
import {ButtonName} from "./buttonName";
import {ClockIcon} from "./clockIcon";

/** What the numbers to compare your moves with mean. */
export const AboutPar: FC = () => (
    <>
        <p>
            <b>Par</b> is the fewest swaps needed to get from the initial board to the hidden words. You can actually
            beat Par, though, since you may be able to make other words in fewer swaps.
        </p>
        <p>
            <b>Min</b> is the fewest swaps needed to make any set of words in the lexicon, so you can't beat Min. On
            larger boards there's not enough time to check all the possibilities, so "20 to 25" means you can do it in
            25 swaps and definitely can't in fewer than 20.
        </p>
    </>
);

/** The instructions, behind a button. */
export const Help: FC = () => {
    const dialog = useRef<HTMLDialogElement>(null);
    const title = useRef<HTMLHeadingElement>(null);

    /** Open it at the top. By default, it focuses Close, and scrolls down to it. */
    function open() {
        dialog.current?.showModal();
        title.current?.focus({preventScroll: true});
        dialog.current?.scrollTo(0, 0);
    }

    return (
        <>
            <button className="round" aria-label="How to play" onClick={open}>
                ?
            </button>
            <dialog ref={dialog} aria-labelledby="help-title">
                <h2 ref={title} id="help-title" tabIndex={-1}>
                    How to Play
                </h2>
                <p>Swap letters to make a word in each row. You can use any words in the lexicon.</p>
                <ul>
                    <li>To swap 2 letters, drag one onto the other, or tap one and then the other.</li>
                    <li>
                        With a keyboard, use the arrow keys to move around and <kbd>Enter</kbd> or <kbd>Space</kbd> to
                        select a letter. <kbd>Ctrl+Z</kbd> is <ButtonName>Undo</ButtonName>.
                    </li>
                    <li>
                        Each row changes color when it forms a word. Tap <ButtonName>Words</ButtonName> to look up what
                        the words mean, including the hidden ones once the game's over. You can also report words there
                        that aren't real, or real ones that are missing.
                    </li>
                    <li>
                        <ButtonName>Shuffle</ButtonName> counts as a move, too, just like swapping 2 letters.
                    </li>
                    <li>
                        <ButtonName>Undo</ButtonName> takes back a shuffle (including the move it cost you), or a new
                        game if you haven't swapped any letters yet. If you undo a shuffle and shuffle again, you'll get
                        the same board.
                    </li>
                    <li>
                        <ButtonName>Reset</ButtonName> goes back to the initial board, and <ButtonName>Undo</ButtonName>{" "}
                        takes that back. The moves you've made still count, and the timer keeps going. If you've already
                        finished the game, your score stays the same.
                    </li>
                    <li>
                        Once the game's over, you can use <ButtonName>Undo</ButtonName> to go back through the whole
                        game. Your score stays the same, though.
                    </li>
                    <li>
                        For a given lexicon and board size, your best score is the fewest moves you've won in, and in
                        case of a tie, the fastest time. Only games you won count towards your average, so giving up
                        doesn't affect it. The timer stops while the game's hidden.
                    </li>
                    <li>
                        Everyone gets the same <ButtonName>Daily</ButtonName> puzzle, with a new one at midnight. Win
                        each day to keep your streak going. Giving up breaks it. In <ButtonName>Free Play</ButtonName>{" "}
                        you can play as many games as you want.
                    </li>
                    <li>
                        The <ButtonName>Leaderboard</ButtonName> for each daily puzzle goes by fewest moves, then
                        fastest time. There are also all-time leaderboards for the daily puzzles and for free play
                        (separately for each lexicon and size). These go by best score, most solved, average, or win
                        rate. There, if you skip a game, it counts as one you didn't solve. Nothing about you is sent
                        unless you join. If you report a word, only the word and what you write about it are.
                    </li>
                    <li>
                        Tap{" "}
                        <ButtonName>
                            <ClockIcon size={14} />
                            <span className="visually-hidden">Past games</span>
                        </ButtonName>{" "}
                        to see your past games, including the boards, all saved in this browser. You can sort them by
                        fewest moves or fastest time, and export them to a file to import on another device.
                    </li>
                    <li>
                        The lexicon is just the list of words. In <ButtonName>Free Play</ButtonName>, selecting a
                        different lexicon or board size starts a new game.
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
