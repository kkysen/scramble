import {dailyGame} from "../src/main/daily";
import type {Position} from "../src/main/letters";
import type {GameState, Outcome} from "../src/main/rules";
import {boardOfShuffle} from "../src/main/seeded";
import type {Move, Submission} from "../src/main/submission";
import {ApiError} from "./apiError";
import {windowLength} from "./dailyWindow";
import {dailyLexicon} from "./words";

/** Far more than solving the largest boards takes. Reading them takes most of the CPU time, not playing them. */
export const maxMoves = 5000;

function invalid(message: string): ApiError {
    return new ApiError(400, "invalidResult", message);
}

export function wrongResult(message: string): ApiError {
    return new ApiError(422, "wrongResult", message);
}

function parsePosition(value: unknown): Position {
    if (typeof value === "object" && value !== null && "row" in value && "column" in value) {
        const {row, column} = value;
        if (
            typeof row === "number" &&
            typeof column === "number" &&
            Number.isInteger(row) &&
            Number.isInteger(column)
        ) {
            return {row, column};
        }
    }
    throw invalid("a position must have a whole `row` and `column`");
}

function parseMove(value: unknown): Move {
    if (value === "shuffle" || value === "reset") {
        return value;
    }
    if (!Array.isArray(value) || value.length !== 2) {
        throw invalid('a move must be two positions, "shuffle", or "reset"');
    }
    return [parsePosition(value[0]), parsePosition(value[1])];
}

export function parseSubmission(value: unknown): Submission {
    if (typeof value !== "object" || value === null || !("result" in value && "time" in value && "moves" in value)) {
        throw invalid("a result must have `result`, `time`, and `moves`");
    }
    const {result, time, moves} = value;
    if (result !== "won" && result !== "gaveUp") {
        throw invalid('`result` must be "won" or "gaveUp"');
    }
    if (typeof time !== "number" || !Number.isInteger(time) || time < 0 || time > windowLength) {
        throw invalid(`\`time\` must be a whole number from 0 to ${windowLength}`);
    }
    if (!Array.isArray(moves) || moves.length > maxMoves) {
        throw invalid(`\`moves\` must be a list of at most ${maxMoves} moves`);
    }
    return {result, time, moves: moves.map(parseMove)};
}

/** How many of the moves count. Resetting doesn't, but the moves before it still do. */
export function countedMoves(moves: readonly Move[]): number {
    return moves.filter(move => move !== "reset").length;
}

/** The games of the few days open since the Worker started, since finding their words is the slowest part. */
const games = new Map<string, GameState>();

function gameOf(day: string): GameState {
    let game = games.get(day);
    if (!game) {
        game = dailyGame(dailyLexicon, day);
        games.set(day, game);
    }
    return game;
}

/**
 * The board after all of the moves, or throw if any of them can't be made.
 * The boards in between aren't checked, since going on after a win only makes the score worse.
 */
export function replay(
    {solution, words}: Pick<GameState, "solution" | "words">,
    seed: string,
    moves: readonly Move[],
): string[] {
    // Neither a shuffle nor a reset depends on the board before it, so only the last one matters.
    const lastShuffle = moves.lastIndexOf("shuffle");
    const lastReset = moves.lastIndexOf("reset");
    const numShuffles = moves.filter(move => move === "shuffle").length;
    const board = lastReset >= lastShuffle ? words : boardOfShuffle(solution, seed, numShuffles - 1);
    const rows = board.map(word => [...word]);
    moves.forEach((move, i) => {
        if (move === "shuffle" || move === "reset") {
            return;
        }
        const [a, b] = move;
        const rowA = rows[a.row];
        const rowB = rows[b.row];
        const letterA = rowA?.[a.column];
        const letterB = rowB?.[b.column];
        if (!rowA || !rowB || letterA === undefined || letterB === undefined) {
            throw wrongResult("there is no letter at a position");
        }
        if (a.row === b.row && a.column === b.column) {
            throw wrongResult("a letter can't be swapped with itself");
        }
        if (i > lastShuffle && i > lastReset) {
            rowA[a.column] = letterB;
            rowB[b.column] = letterA;
        }
    });
    return rows.map(row => row.join(""));
}

/** Play the moves again from the start of the day's puzzle, and throw if they don't give that result. */
export function checkSubmission(day: string, {result, moves, time}: Submission): Outcome {
    const isSolved = replay(gameOf(day), day, moves).every(word => dailyLexicon.checkWord(word));
    if (isSolved !== (result === "won")) {
        throw wrongResult(result === "won" ? "the moves don't solve the puzzle" : "the moves solve the puzzle");
    }
    return {result, numMoves: countedMoves(moves), time};
}
