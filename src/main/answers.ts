import {leastMoves} from "./bound";
import {improveMoves} from "./improve";
import {type Answer, type Puzzle, solve} from "./solver";

// In milliseconds. They're short so that they don't use up a phone's battery.
const maxSolveTime = 1000;
const maxImproveTime = 1500;
/** More time hardly helps. */
const maxBoundTime = 250;

/** Solve a board, and then, if it was too big to be sure of the fewest moves, look for fewer, and how few there can be. */
export function* answersTo(puzzle: Puzzle): Generator<Answer, void> {
    const answer = solve(puzzle, maxSolveTime);
    yield answer;
    if (!answer.isFewest) {
        const fewestMoves = Math.min(answer.fewestMoves, improveMoves(puzzle, maxImproveTime));
        const least = leastMoves(puzzle, maxBoundTime);
        yield {...answer, fewestMoves, leastMoves: least, isFewest: fewestMoves === least};
    }
}
