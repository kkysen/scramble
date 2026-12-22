import {dayNumber, dayOfNumber} from "./day";
import type {FinishedGame} from "./history";

// Neither is in any lexicon's words, and JSON doesn't escape them.
export const gameSeparator = "|";
const fieldSeparator = ",";

const results = {won: "w", gaveUp: "g"} as const;

/** A game as a short string, without its lexicon, and only to the second of when it ended. */
export function packGame({endedAt, outcome, solution, start, end, daily}: FinishedGame): string {
    const solutionLetters = solution.join("");
    const endLetters = end.join("");
    return [
        Math.floor(endedAt / 1000).toString(36),
        results[outcome.result],
        outcome.numMoves.toString(36),
        outcome.time.toString(36),
        solutionLetters,
        start.join(""),
        // Most wins are with the hidden words.
        endLetters === solutionLetters ? "" : endLetters,
        // Only daily puzzles have this field at all.
        ...(daily === undefined ? [] : [dayNumber(daily).toString(36)]),
    ].join(fieldSeparator);
}

/** What a packed game says, which still has to be checked, or nothing if it isn't laid out like one. */
export function unpackGame(lexicon: string, packed: string) {
    const fields = packed.split(fieldSeparator);
    if (fields.length !== 7 && fields.length !== 8) {
        return undefined;
    }
    const [endedAt, result, numMoves, time, solution, start, end, daily] = fields as [
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string?,
    ];
    return {
        endedAt: parseBase36(endedAt) * 1000,
        lexicon,
        outcome: {
            result: result === results.won ? "won" : result === results.gaveUp ? "gaveUp" : undefined,
            numMoves: parseBase36(numMoves),
            time: parseBase36(time),
        },
        solution: splitBoard(solution),
        start: splitBoard(start),
        end: splitBoard(end || solution),
        // One that isn't a day has to be noticed, so it can't be left out.
        ...(daily !== undefined && {daily: dayOfNumber(parseBase36(daily)) ?? null}),
    };
}

/** `parseInt` alone would accept junk after the digits. */
function parseBase36(digits: string): number {
    return /^[0-9a-z]+$/.test(digits) ? Number.parseInt(digits, 36) : Number.NaN;
}

/** Row `i` always has `i + 1` letters, so the words need nothing between them. */
function splitBoard(joined: string): string[] | undefined {
    const letters = [...joined];
    const words: string[] = [];
    let taken = 0;
    while (taken < letters.length) {
        const length = words.length + 1;
        words.push(letters.slice(taken, taken + length).join(""));
        taken += length;
    }
    return taken === letters.length ? words : undefined;
}
