import {expect, test} from "bun:test";
import {countExactly} from "./count";
import {describeCount} from "./describeCount";
import {estimateSolutions} from "./estimate";
import {startGame} from "./rules";
import {prepare, solve, wordsToTry} from "./solver";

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

test("the exact count is the same as the solver's", () => {
    for (let i = 0; i < 10; i++) {
        const puzzle = randomPuzzle(4, 30);
        const {numSolutions, countedAll} = solve(puzzle, 10_000);
        expect(countedAll).toBeTrue();
        expect(countExactly(puzzle, 1e8)).toBe(numSolutions);
    }
});

test("the exact count works with only one letter, and gives up if it would take too long", () => {
    const words = [["a"], ["aa"]];
    expect(countExactly({board: ["a", "aa"], solution: ["a", "aa"], words}, 1e8)).toBe(1);
    expect(countExactly(randomPuzzle(5, 30), 10)).toBeUndefined();
});

test("the estimate is close to the exact count", () => {
    const puzzle = randomPuzzle(6, 200);
    // Without any time for tables, so that every row but the first is random.
    const {numSolutions, error} = estimateSolutions(prepare(puzzle, 0), 150);
    const exact = countExactly(puzzle, 1e9);
    if (exact === undefined) {
        throw new Error("it should be small enough to count");
    }
    expect(error).toBeLessThan(0.3);
    // It's random, so leave a lot of room.
    expect(Math.abs(numSolutions / exact - 1)).toBeLessThan(6 * error + 0.05);
});

test("counts are described by how sure they are", () => {
    const answer = {fewestMoves: 3, isFewest: true};
    expect(describeCount({...answer, numSolutions: 1, countedAll: true})).toBe("1 solution");
    expect(describeCount({...answer, numSolutions: 1234, countedAll: true})).toBe("1,234 solutions");
    expect(describeCount({...answer, numSolutions: 1234, countedAll: false})).toBe("At least 1,234 solutions");
    const estimated = {...answer, countedAll: false, isEstimate: true};
    expect(describeCount({...estimated, numSolutions: 93_400})).toBe("About 93,000 solutions");
    expect(describeCount({...estimated, numSolutions: 9.34e10})).toBe("About 93 billion solutions");
    expect(describeCount({...estimated, numSolutions: 2.48e36})).toBe("About 2 × 10³⁶ solutions");
    expect(describeCount({...estimated, numSolutions: 9.9e36})).toBe("About 10³⁷ solutions");
});
