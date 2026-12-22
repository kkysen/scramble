import {leastMoves} from "./bound";
import {countExactly} from "./count";
import {estimateSolutions} from "./estimate";
import {improveMoves} from "./improve";
import {type Answer, prepare, type Puzzle, solve} from "./solver";

// In milliseconds. They're short so that they don't use up a phone's battery.
const maxSolveTime = 1000;
const maxEstimateTime = 500;
const maxImproveTime = 1500;
/** More time hardly helps. */
const maxBoundTime = 250;
/** Up to 4 to 8 seconds on a laptop, which was enough for all the boards of size 8 that were tried, but none of size 9. */
const maxCountSteps = 2e9;
/** The most that an estimate can be off, as a share of it. */
const maxError = 0.3;

/** Solve a board, and then, if it was too big for that, work out better answers. */
export function* answersTo(puzzle: Puzzle): Generator<Answer, void> {
    const prepared = prepare(puzzle, maxSolveTime * 0.4);
    let answer = solve(puzzle, maxSolveTime, prepared);
    yield answer;
    if (!answer.countedAll) {
        const {numSolutions, error} = estimateSolutions(prepared, maxEstimateTime);
        if (error < maxError && numSolutions > answer.numSolutions) {
            answer = {...answer, numSolutions, isEstimate: true};
            yield answer;
        }
    }
    if (!answer.isFewest) {
        const fewestMoves = Math.min(answer.fewestMoves, improveMoves(puzzle, maxImproveTime));
        const least = leastMoves(puzzle, maxBoundTime);
        answer = {...answer, fewestMoves, leastMoves: least, isFewest: fewestMoves === least};
        yield answer;
    }
    if (!answer.countedAll) {
        const numSolutions = countExactly(puzzle, maxCountSteps);
        if (numSolutions !== undefined) {
            yield {...answer, numSolutions, countedAll: true, isEstimate: false};
        }
    }
}
