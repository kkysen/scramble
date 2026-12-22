import {expect, test} from "bun:test";
import {leastMoves} from "./bound";
import {improveMoves} from "./improve";
import {startGame} from "./rules";
import {solve, wordsToTry} from "./solver";
import {fewestSwaps} from "./swaps";

const letters = [..."aaeeinstr"];

function randomPuzzle(size: number, numWords: number) {
    const randomWord = (length: number) =>
        Array.from({length}, () => letters[Math.floor(Math.random() * letters.length)]).join("");
    const allWords = Array.from({length: size}, (_, i) => [
        ...new Set(Array.from({length: numWords}, () => randomWord(i + 1))),
    ]);
    const solution = allWords.map(words => words[Math.floor(Math.random() * words.length)] ?? "");
    const board = startGame(solution).words;
    return {board, solution, words: wordsToTry(board, length => allWords[length - 1] ?? [])};
}

test("the fewest moves are never more than it finds, or less than the bound", () => {
    let numFewest = 0;
    for (let i = 0; i < 10; i++) {
        const puzzle = randomPuzzle(5, 40);
        const {fewestMoves, isFewest} = solve(puzzle, 10_000);
        expect(isFewest).toBeTrue();
        const found = improveMoves(puzzle, 20);
        expect(found).toBeGreaterThanOrEqual(fewestMoves);
        expect(found).toBeLessThanOrEqual(fewestSwaps(puzzle.board, puzzle.solution));
        const least = leastMoves(puzzle, 20);
        expect(least).toBeGreaterThan(0);
        expect(least).toBeLessThanOrEqual(fewestMoves);
        if (found === fewestMoves) {
            numFewest++;
        }
    }
    // It's random, but it nearly always finds the fewest on boards this small.
    expect(numFewest).toBeGreaterThanOrEqual(5);
});

test("it finds fewer moves than par on a board that's too big to go through", () => {
    const puzzle = randomPuzzle(12, 1000);
    expect(improveMoves(puzzle, 200)).toBeLessThan(fewestSwaps(puzzle.board, puzzle.solution));
});

test("hidden words that aren't in the lexicon any more are still a solution", () => {
    const puzzle = {board: ["t", "ea", "ata"], solution: ["a", "at", "tea"], words: [["a"], ["at"], []]};
    expect(improveMoves(puzzle, 20)).toBe(3);
    expect(leastMoves(puzzle, 20)).toBe(0);
});
