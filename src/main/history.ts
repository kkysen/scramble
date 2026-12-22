import {isDay} from "./day";
import {gameSeparator, packGame, unpackGame} from "./historyPacking";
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
    /** The day whose daily puzzle it was, like `2026-12-22`, if it was one. */
    readonly daily?: string;
}

/** The record of a game that has just ended, or nothing if it started solved, and so wasn't played. */
export function finishedGame(
    lexicon: string,
    game: GameState,
    endedAt: number,
    daily?: string,
): FinishedGame | undefined {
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
        ...(daily !== undefined && {daily}),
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
    const {endedAt, lexicon, outcome, solution, start, end, daily} = value;
    if (
        !isCount(endedAt) ||
        typeof lexicon !== "string" ||
        !isOutcome(outcome) ||
        !isBoard(solution) ||
        !isBoardOf(start, solution) ||
        !isBoardOf(end, solution) ||
        !(daily === undefined || isDay(daily))
    ) {
        return undefined;
    }
    return {endedAt, lexicon, outcome, solution, start, end, ...(daily !== undefined && {daily})};
}

/** What's saved, apart from what can't be read, which is kept to save again. */
interface Saved {
    /** Oldest first. */
    readonly games: FinishedGame[];
    /** The packed games that can't be read, by lexicon. */
    readonly unreadGames: ReadonlyMap<string, readonly string[]>;
    readonly unreadEntries: readonly unknown[];
}

/**
 * Each entry is a lexicon and its packed games, or a game as an object,
 * which is how older versions of the app save them.
 */
function parseSaved(raw: readonly unknown[]): Saved {
    const games: FinishedGame[] = [];
    const unreadGames = new Map<string, string[]>();
    const unreadEntries: unknown[] = [];
    for (const entry of raw) {
        if (isPackedEntry(entry)) {
            const [lexicon, packedGames] = entry;
            for (const packed of packedGames.split(gameSeparator)) {
                const game = parseFinishedGame(unpackGame(lexicon, packed));
                if (game) {
                    games.push(game);
                } else {
                    unreadGames.set(lexicon, [...(unreadGames.get(lexicon) ?? []), packed]);
                }
            }
        } else {
            const game = parseFinishedGame(entry);
            if (game) {
                games.push(game);
            } else {
                unreadEntries.push(entry);
            }
        }
    }
    games.sort((a, b) => a.endedAt - b.endedAt);
    return {games, unreadGames, unreadEntries};
}

function isPackedEntry(entry: unknown): entry is readonly [string, string] {
    return Array.isArray(entry) && entry.length === 2 && entry.every(part => typeof part === "string");
}

/** An array even so, since older versions of the app take anything else to be empty, and would overwrite it. */
function packSaved({games, unreadGames, unreadEntries}: Saved): unknown[] {
    const byLexicon = new Map([...unreadGames].map(([lexicon, packed]) => [lexicon, [...packed]]));
    for (const game of games) {
        const packed = byLexicon.get(game.lexicon);
        if (packed) {
            packed.push(packGame(game));
        } else {
            byLexicon.set(game.lexicon, [packGame(game)]);
        }
    }
    const entries = [...byLexicon].map(([lexicon, packed]) => [lexicon, packed.join(gameSeparator)]);
    return [...unreadEntries, ...entries];
}

/** Every finished game, oldest first. */
export function loadHistory(): FinishedGame[] {
    return parseSaved(loadRaw()).games;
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
    const saved = parseSaved(loadRaw());
    const raw = packSaved({...saved, games: [...saved.games, game].sort((a, b) => a.endedAt - b.endedAt)});
    trySave(key, raw);
    return parseSaved(raw).games;
}

/** Save the games that aren't here yet, and return all of them, or nothing if the browser has no room for them. */
export function addAllToHistory(
    newGames: readonly FinishedGame[],
): {readonly games: FinishedGame[]; readonly numAdded: number} | undefined {
    const saved = parseSaved(loadRaw());
    // Packed, since games saved by older versions of the app still have the milliseconds of when they ended.
    const keyOf = (game: FinishedGame) => `${game.lexicon}${gameSeparator}${packGame(game)}`;
    const known = new Set(saved.games.map(keyOf));
    const added = new Map(newGames.map(game => [keyOf(game), game] as const).filter(([key]) => !known.has(key)));
    const games = [...saved.games, ...added.values()].sort((a, b) => a.endedAt - b.endedAt);
    if (added.size > 0 && !trySave(key, packSaved({...saved, games}))) {
        return undefined;
    }
    return {games, numAdded: added.size};
}
