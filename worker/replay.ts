import {dailyGame, shuffleDaily} from "../src/main/daily";
import type {Position} from "../src/main/letters";
import {type GameState, isSolved, type Outcome, swap} from "../src/main/rules";
import {ApiError} from "./apiError";
import {windowLength} from "./dailyWindow";
import {dailyLexicon} from "./words";

/** More could take longer than the 10 ms of CPU time that a request gets on the free plan. */
export const maxMoves = 500;

/** A swap of two letters, or a shuffle. */
export type Move = readonly [Position, Position] | "shuffle";

export interface Submission {
    readonly result: Outcome["result"];
    /** In milliseconds. */
    readonly time: number;
    /** Every move that wasn't undone, oldest first. */
    readonly moves: readonly Move[];
}

function invalid(message: string): ApiError {
    return new ApiError(400, "invalidResult", message);
}

function wrong(message: string): ApiError {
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
    if (value === "shuffle") {
        return value;
    }
    if (!Array.isArray(value) || value.length !== 2) {
        throw invalid('a move must be two positions, or "shuffle"');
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

function applyMove(game: GameState, move: Move, day: string): GameState {
    if (move === "shuffle") {
        return shuffleDaily(game, day);
    }
    const [a, b] = move;
    if (game.words[a.row]?.[a.column] === undefined || game.words[b.row]?.[b.column] === undefined) {
        throw wrong("there is no letter at a position");
    }
    if (a.row === b.row && a.column === b.column) {
        throw wrong("a letter can't be swapped with itself");
    }
    return swap(game, a, b);
}

/** Play the moves again from the start of the day's puzzle, and throw if they don't give that result. */
export function checkSubmission(day: string, {result, moves, time}: Submission): Outcome {
    const solved = (game: GameState) => isSolved(game, word => dailyLexicon.checkWord(word));
    let game = gameOf(day);
    for (const move of moves) {
        if (solved(game)) {
            throw wrong("the puzzle was already solved before the last move");
        }
        game = applyMove(game, move, day);
    }
    if (solved(game) !== (result === "won")) {
        throw wrong(result === "won" ? "the moves don't solve the puzzle" : "the moves solve the puzzle");
    }
    return {result, numMoves: game.numMoves, time};
}
