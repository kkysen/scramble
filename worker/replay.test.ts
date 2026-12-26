import {expect, test} from "bun:test";
import {dailyLexiconName} from "../src/main/daily";
import type {Move} from "../src/main/submission";
import {ApiError} from "./apiError";
import {windowLength} from "./dailyWindow";
import {checkSubmission, maxMoves, parseSubmission} from "./replay";
import {winningMoves} from "./testMoves";
import {dailyLexicon} from "./words";

const day = "2026-12-22";
const win = winningMoves(day);
const time = 60_000;

function codeOf(run: () => unknown): string | undefined {
    try {
        run();
    } catch (error) {
        if (error instanceof ApiError) {
            return error.code;
        }
        throw error;
    }
    return undefined;
}

test("the Worker has the lexicon of the daily puzzle", () => {
    expect(dailyLexicon.name).toBe(dailyLexiconName);
    expect(dailyLexicon.wordsOfLength(5).length).toBeGreaterThan(1000);
});

test("accepts wins, with and without shuffles", () => {
    expect(checkSubmission(day, {result: "won", time, moves: win})).toEqual({
        result: "won",
        numMoves: win.length,
        time,
    });
    const shuffled = winningMoves(day, 3);
    expect(checkSubmission(day, {result: "won", time, moves: shuffled}).numMoves).toBe(shuffled.length);
});

test("moves before a reset still count", () => {
    for (const before of [win.slice(0, -1), winningMoves(day, 2).slice(0, -1)]) {
        const moves: Move[] = [...before, "reset", ...win];
        expect(checkSubmission(day, {result: "won", time, moves}).numMoves).toBe(before.length + win.length);
    }
    // It's back to the first board, not the shuffled one.
    const [a, b] = [winningMoves(day, 1), winningMoves(day, 1).slice(1)];
    expect(codeOf(() => checkSubmission(day, {result: "won", time, moves: [...a, "reset", ...b]}))).toBe("wrongResult");
    // Shuffles before it still count towards which one is next.
    const second = winningMoves(day, 2);
    const moves: Move[] = ["shuffle", "reset", ...second.slice(1)];
    expect(checkSubmission(day, {result: "won", time, moves}).numMoves).toBe(second.length);
});

test("accepts giving up, even right away", () => {
    const moves = win.slice(0, -1);
    expect(checkSubmission(day, {result: "gaveUp", time, moves}).numMoves).toBe(moves.length);
    expect(checkSubmission(day, {result: "gaveUp", time, moves: []}).numMoves).toBe(0);
});

test("rejects forged results", () => {
    const [first] = win;
    if (!first || typeof first === "string") {
        throw new Error("the first move should be a swap");
    }
    const [a, b] = first;
    const forged: Record<string, Move[]> = {
        "no moves": [],
        "one move short": win.slice(0, -1),
        "moves after winning": [...win, "shuffle"],
        "the wrong shuffles": ["shuffle", ...win],
        "outside of the board": [[a, {row: 5, column: 0}], ...win],
        "a negative position": [[{row: -1, column: 0}, b], ...win],
        "a letter with itself": [[a, a], ...win],
    };
    for (const [name, moves] of Object.entries(forged)) {
        expect([name, codeOf(() => checkSubmission(day, {result: "won", time, moves}))]).toEqual([name, "wrongResult"]);
    }
    // Another day's moves.
    expect(codeOf(() => checkSubmission("2026-12-23", {result: "won", time, moves: win}))).toBe("wrongResult");
    // Hiding a win as giving up.
    expect(codeOf(() => checkSubmission(day, {result: "gaveUp", time, moves: win}))).toBe("wrongResult");
});

test("only reads well-formed results", () => {
    const moves: Move[] = [...win, "shuffle"];
    const good = {result: "won" as const, time, moves};
    expect(parseSubmission(JSON.parse(JSON.stringify(good)))).toEqual(good);
    expect(parseSubmission({...good, time: windowLength}).time).toBe(windowLength);
    const position = {row: 0, column: 0};
    const badTimes = [-1, 1.5, "1", null, windowLength + 1];
    const badMoves = ["swap", null, [], [position], [position, position, position], [position, {row: 0.5, column: 0}]];
    const bad: unknown[] = [
        null,
        [],
        {},
        {...good, result: "lost"},
        {...good, moves: "shuffle"},
        {...good, moves: Array(maxMoves + 1).fill("shuffle")},
        ...badTimes.map(time => ({...good, time})),
        ...badMoves.map(move => ({...good, moves: [move]})),
    ];
    for (const value of bad) {
        expect(codeOf(() => parseSubmission(value))).toBe("invalidResult");
    }
});
