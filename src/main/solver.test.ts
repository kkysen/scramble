import {expect, test} from "bun:test";
import {startGame} from "./rules";
import {type Answer, solve, wordsToTry} from "./solver";
import {fewestSwaps} from "./swaps";

const letters = [..."aaeeinstr"];

/** Up to `numWords` made-up words of every length. */
function madeUpWords(size: number, numWords: number): string[][] {
    const randomWord = (length: number) =>
        Array.from({length}, () => letters[Math.floor(Math.random() * letters.length)]).join("");
    return Array.from({length: size}, (_, i) => [...new Set(Array.from({length: numWords}, () => randomWord(i + 1)))]);
}

/** The same answer, by going through every choice of words. */
function solveSlowly(board: readonly string[], words: readonly (readonly string[])[]): Answer {
    const sorted = (rows: readonly string[]) => [...rows.join("")].sort().join("");
    const target = sorted(board);
    let solutions: string[][] = [[]];
    for (const row of words) {
        solutions = solutions.flatMap(rows => row.map(word => [...rows, word]));
    }
    solutions = solutions.filter(rows => sorted(rows) === target);
    return {
        numSolutions: solutions.length,
        countedAll: true,
        fewestMoves: Math.min(...solutions.map(rows => fewestSwaps(board, rows))),
        isFewest: true,
    };
}

function randomPuzzle(size: number, numWords: number) {
    const allWords = madeUpWords(size, numWords);
    const solution = allWords.map(words => words[Math.floor(Math.random() * words.length)] ?? "");
    const board = startGame(solution).words;
    return {allWords, puzzle: {board, solution, words: wordsToTry(board, length => allWords[length - 1] ?? [])}};
}

test("the answer is the same as from going through every choice of words", () => {
    for (let i = 0; i < 40; i++) {
        const {allWords, puzzle} = randomPuzzle(4, 12);
        expect(solve(puzzle, 10_000)).toEqual(solveSlowly(puzzle.board, allWords));
    }
});

test("only words that can be spelled with the board's letters are tried", () => {
    const words = ["a", "b", "at", "aa", "tt", "bat"];
    expect(wordsToTry(["t", "ab"], length => words.filter(word => word.length === length))).toEqual([
        ["a", "b"],
        ["at"],
    ]);
});

test("without enough time, the answer is what was found so far", () => {
    const {puzzle} = randomPuzzle(7, 3000);
    const {board, solution} = puzzle;
    const {numSolutions, countedAll, fewestMoves, isFewest} = solve(puzzle, 0);
    expect(countedAll).toBeFalse();
    expect(isFewest).toBeFalse();
    expect(numSolutions).toBeGreaterThanOrEqual(1);
    expect(fewestMoves).toBeLessThanOrEqual(fewestSwaps(board, solution));
});
