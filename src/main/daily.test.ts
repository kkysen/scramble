import {expect, test} from "bun:test";
import {dailyGame, describeResult, streakOf} from "./daily";
import {dayNumber, dayOfNumber} from "./day";
import type {FinishedGame} from "./history";
import {isSolved, type Outcome, swap, undo} from "./rules";
import {shuffleSeeded} from "./seeded";
import {lexiconOf} from "./testLexicon";

const letters = [..."abcdefghijklmnopqrst"];
/** A lot of words of each length up to 6. */
const words = letters.flatMap(a =>
    letters.flatMap(b => [a, `${a}${b}`, `${b}a${a}`, `${a}${b}er`, `${b}${a}ing`, `${a}${b}ings`]),
);
const lexicon = lexiconOf(words);
const isWord = (word: string) => lexicon.checkWord(word);

const days = Array.from({length: 200}, (_, i) => dayOfNumber(dayNumber("2026-12-22") + i) ?? "");

test("everyone gets the same puzzle", () => {
    // If this fails, everyone's puzzle has changed, even in the middle of a day.
    const {solution, words} = dailyGame(lexicon, "2026-12-22");
    expect({solution, words}).toMatchInlineSnapshot(`
      {
        "solution": [
          "g",
          "fs",
          "naf",
          "jjer",
          "pcing",
        ],
        "words": [
          "s",
          "jf",
          "faj",
          "gigc",
          "nprne",
        ],
      }
    `);
    expect(dailyGame(lexicon, "2026-12-22")).toEqual(dailyGame(lexicon, "2026-12-22"));
});

test("each day has another puzzle, of size 5, and none start solved", () => {
    const games = days.map(day => dailyGame(lexicon, day));
    expect(new Set(games.map(game => game.solution.join())).size).toBe(days.length);
    for (const game of games) {
        expect(game.words.map(word => word.length)).toEqual([1, 2, 3, 4, 5]);
        expect(isSolved(game, isWord)).toBeFalse();
    }
});

test("changing the lexicon a little keeps almost every puzzle", () => {
    const changed = lexiconOf([...words.filter(word => word !== "baing"), "zzzzz", "zz"].reverse());
    const kept = days.filter(
        day => dailyGame(changed, day).solution.join() === dailyGame(lexicon, day).solution.join(),
    );
    expect(kept.length).toBeGreaterThan(days.length * 0.95);
});

test("a board that is solved however it's dealt doesn't hang", () => {
    expect(dailyGame(lexiconOf(["a", "aa"]), "2026-12-22").words).toEqual(["a", "aa"]);
});

test("everyone's first shuffle gives the same board, and their second another one", () => {
    const day = "2026-12-22";
    const game = dailyGame(lexicon, day);
    const first = shuffleSeeded(game, day);
    const second = shuffleSeeded(first, day);
    const swapped = swap(game, {row: 0, column: 0}, {row: 4, column: 4});
    expect(shuffleSeeded(swapped, day).words).toEqual(first.words);
    expect(new Set([game, first, second].map(({words}) => words.join())).size).toBe(3);
    expect(shuffleSeeded(undo(second), day).words).toEqual(second.words);
});

const finished = (daily: string | undefined, result: Outcome["result"] = "won"): FinishedGame => ({
    endedAt: 0,
    lexicon: "English",
    outcome: {result, numMoves: 1, time: 0},
    solution: ["a"],
    start: ["a"],
    end: ["a"],
    ...(daily !== undefined && {daily}),
});

test("a streak is of days in a row that were won", () => {
    const wins = ["2026-12-28", "2026-12-30", "2026-12-31", "2027-01-01"].map(day => finished(day));
    expect(streakOf(wins, "2027-01-01")).toBe(3);
    // There is still time to win the next one.
    expect(streakOf(wins, "2027-01-02")).toBe(3);
    expect(streakOf(wins, "2027-01-03")).toBe(0);
    expect(streakOf([finished(undefined)], "2027-01-01")).toBe(0);
    expect(streakOf([...wins, finished("2027-01-02", "gaveUp")], "2027-01-02")).toBe(0);
    expect(streakOf([...wins, finished("2027-01-02", "gaveUp"), finished("2027-01-03")], "2027-01-03")).toBe(1);
});

test("only the first result of a day counts", () => {
    const day = "2026-12-22";
    expect(streakOf([finished(day), finished(day, "gaveUp")], day)).toBe(1);
    expect(streakOf([finished(day, "gaveUp"), finished(day)], day)).toBe(0);
});

test("a shared result gives away no words", () => {
    const won: Outcome = {result: "won", numMoves: 6, time: 83_000};
    const answer = {numSolutions: 9, countedAll: true, fewestMoves: 5, isFewest: true};
    const [title, ...rest] = describeResult("2026-12-22", won, answer, 3, "https://example.com/").split("\n");
    expect(title).toMatch(/^Scramble, .*2026/);
    expect(rest).toEqual(["Won in 6 moves and 1:23 (min 5)", "Streak: 3 days", "https://example.com/"]);
    const gaveUp = describeResult("2026-12-22", {...won, result: "gaveUp"}, undefined, 0, "https://example.com/");
    expect(gaveUp.split("\n").slice(1)).toEqual(["Gave up in 6 moves and 1:23", "https://example.com/"]);
});
