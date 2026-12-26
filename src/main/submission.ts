import type {Position} from "./letters";
import type {GameState, Outcome} from "./rules";

/** A swap of two letters, a shuffle, or going back to the first board, which doesn't count as a move. */
export type Move = readonly [Position, Position] | "shuffle" | "reset";

/** What the leaderboard is sent about a daily puzzle, to play it again and check it. */
export interface Submission {
    readonly result: Outcome["result"];
    /** In milliseconds. */
    readonly time: number;
    /** Every move that wasn't undone, oldest first. */
    readonly moves: readonly Move[];
}

/** For a game that has just ended, since Undo takes its steps away again. */
export function submissionOf({steps, outcome}: GameState): Submission | undefined {
    if (!outcome) {
        return undefined;
    }
    const {result, time} = outcome;
    // Giving up is a step too, to undo it, but it isn't a move.
    const moves = result === "gaveUp" ? steps.slice(0, -1) : steps;
    return {result, time, moves: moves.map(step => step.swap ?? (step.isReset ? "reset" : "shuffle"))};
}
