import {type FinishedGame, winningScores} from "./history";
import type {Lexicon} from "./lexicon";
import {
    addTime,
    canUndo,
    checkWin,
    compareScores,
    countMoves,
    describeScore,
    type GameState,
    type Outcome,
    startGame,
    undo,
} from "./rules";

export interface Playing {
    readonly lexicon: Lexicon;
    /** The size chosen for it, which can be more than the lexicon has words for. */
    readonly size: number;
    readonly game: GameState;
}

/** The game being played. Like a game, it never changes: each function below returns the next one. */
export interface Session extends Playing {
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

/** Go on with a saved game if it's of this size. Otherwise, start a new one. */
export function openSession(lexicon: Lexicon, size: number, saved: GameState | undefined): Session {
    if (saved?.words.length === playableSize(lexicon, size)) {
        return {lexicon, size, game: checked(lexicon, saved), previous: undefined};
    }
    return {...play(lexicon, size), previous: undefined};
}

/** Start a new game, keeping the last one to go back to. */
export function startNext({lexicon, size, game}: Session, nextLexicon: Lexicon, nextSize: number): Session {
    // So that going back to it doesn't animate its last swap again.
    const previous = {lexicon, size, game: {...game, selected: undefined, lastSwap: undefined}};
    return {...play(nextLexicon, nextSize), previous};
}

/** Go on to the next state of the same game. */
export function continueGame(session: Session, next: GameState): Session {
    const game = checked(session.lexicon, next);
    // The first swap drops the previous game, but shuffles don't.
    const hasSwapped = game.steps.at(-1)?.swap !== undefined;
    return {...session, game, previous: hasSwapped ? undefined : session.previous};
}

/** Count more time played in this game. */
export function playedFor(session: Session, time: number): Session {
    return {...session, game: addTime(session.game, time)};
}

/** What Undo goes back to, if anything. The shuffles of this game are undone before going back to the previous one. */
export function undoSession(session: Session): Session | undefined {
    if (canUndo(session.game)) {
        return continueGame(session, undo(session.game));
    }
    return session.previous && {...session.previous, previous: undefined};
}

/** The best score of any win like this game, if there has been one. */
export function bestScore({lexicon, game}: Playing, history: readonly FinishedGame[]): Outcome | undefined {
    return winningScores(history, lexicon.name, game.words.length)[0];
}

/** How the game is going. `history` includes it once it ends. */
export function statusOf({lexicon, game}: Playing, history: readonly FinishedGame[]): string {
    const {numMoves, outcome} = game;
    switch (outcome?.result) {
        case "gaveUp":
            return `Gave up in ${describeScore(outcome)}`;
        case "won": {
            // The first win has nothing to beat, and a tie doesn't beat it.
            const [best, second] = winningScores(history, lexicon.name, game.words.length);
            const isNewBest =
                best !== undefined &&
                second !== undefined &&
                compareScores(outcome, best) === 0 &&
                compareScores(outcome, second) < 0;
            return `You won in ${describeScore(outcome)}!${isNewBest ? " New best!" : ""}`;
        }
        case undefined:
            return numMoves === 0 ? "Swap letters until every row is a word." : countMoves(numMoves);
    }
}
