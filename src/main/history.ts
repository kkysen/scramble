import {compareScores, compareTimes, firstBoard, type GameState, type Outcome} from "./rules";
import {isBoard, isBoardOf, isCount, isObject, isOutcome} from "./savedGame";
import {trySave} from "./storage";

const key = "scramble.history.saved";

/** A game that ended, to look back at. */
export interface FinishedGame {
    /** When it ended, in milliseconds since 1970. */
    readonly endedAt: number;
    /** The name of its lexicon. */
    readonly lexicon: string;
    readonly outcome: Outcome;
    readonly solution: readonly string[];
    /** The board it started with. */
    readonly start: readonly string[];
    /** The board that won, or the one that was given up on. */
    readonly end: readonly string[];
}

/** The record of a game that has just ended, or nothing if it started solved, and so wasn't played. */
export function finishedGame(lexicon: string, game: GameState, endedAt: number): FinishedGame | undefined {
    const {solution, words, steps, outcome} = game;
    if (!outcome || (outcome.result === "won" && outcome.numMoves === 0)) {
        return undefined;
    }
    return {
        endedAt,
        lexicon,
        outcome,
        solution,
        start: firstBoard(game),
        // Giving up replaced the board with the solution.
        end: outcome.result === "gaveUp" ? (steps.at(-1)?.words ?? words) : words,
    };
}

/** Everything saved, even what this version of the app can't read. */
function loadRaw(): readonly unknown[] {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
        return Array.isArray(saved) ? saved : [];
    } catch (e) {
        console.warn(e);
        return [];
    }
}

/** Another version of the app can have saved it, so check all of it. */
export function parseFinishedGame(value: unknown): FinishedGame | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const {endedAt, lexicon, outcome, solution, start, end} = value;
    if (
        !isCount(endedAt) ||
        typeof lexicon !== "string" ||
        !isOutcome(outcome) ||
        !isBoard(solution) ||
        !isBoardOf(start, solution) ||
        !isBoardOf(end, solution)
    ) {
        return undefined;
    }
    return {endedAt, lexicon, outcome, solution, start, end};
}

function parseHistory(raw: readonly unknown[]): FinishedGame[] {
    return raw.map(parseFinishedGame).filter(game => game !== undefined);
}

/** Every finished game, oldest first. */
export function loadHistory(): FinishedGame[] {
    return parseHistory(loadRaw());
}

/** How every game with a lexicon and size went. */
export interface Stats {
    readonly numGames: number;
    /** The scores of the wins, best first. */
    readonly wins: readonly Outcome[];
    /** The averages of the wins, if there are any. Giving up isn't a score, and doing it early would lower them. */
    readonly average: {readonly numMoves: number; readonly time: number} | undefined;
}

export function statsOf(history: readonly FinishedGame[], lexicon: string, size: number): Stats {
    const outcomes = history
        .filter(game => game.lexicon === lexicon && game.solution.length === size)
        .map(game => game.outcome);
    const wins = outcomes.filter(outcome => outcome.result === "won").sort(compareScores);
    const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    const average =
        wins.length === 0
            ? undefined
            : {numMoves: mean(wins.map(win => win.numMoves)), time: mean(wins.map(win => win.time))};
    return {numGames: outcomes.length, wins, average};
}

export type HistoryOrder = "newest" | "moves" | "time";

/** Sort games that are newest first. Giving up isn't a score, so by score, those games come after every win. */
export function sortHistory(newestFirst: readonly FinishedGame[], order: HistoryOrder): readonly FinishedGame[] {
    if (order === "newest") {
        return newestFirst;
    }
    const compare = order === "moves" ? compareScores : compareTimes;
    const wins = newestFirst.filter(game => game.outcome.result === "won");
    const others = newestFirst.filter(game => game.outcome.result !== "won");
    return [...wins.sort((a, b) => compare(a.outcome, b.outcome)), ...others];
}

/** Save another finished game, and return all of them. */
export function addToHistory(game: FinishedGame): FinishedGame[] {
    // Load it again, since another tab can have added to it.
    const raw = [...loadRaw(), game];
    trySave(key, raw);
    return parseHistory(raw);
}
