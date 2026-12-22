import {expect, test} from "bun:test";
import {type GameState, isSolved, showSolution, shuffleGame, startGame, tapLetter} from "./rules";

const solution = ["a", "at", "tea", "team"];

const game: GameState = {
    solution: ["a", "at", "tea"],
    words: ["t", "aa", "tea"],
    selected: undefined,
    lastSwap: undefined,
    numMoves: 0,
    showingSolution: false,
};

const isWord = (word: string) => ["a", "at", "tea", "eat"].includes(word);

function sortedLetters(words: readonly string[]): string[] {
    return [...words.join("")].sort();
}

test("a board is a staircase with the same letters as its solution", () => {
    const {words} = startGame(solution);
    expect(words.map(word => word.length)).toEqual([1, 2, 3, 4]);
    expect(sortedLetters(words)).toEqual(sortedLetters(solution));
});

test("tapping two letters swaps them and counts a move", () => {
    const selected = tapLetter(game, {row: 0, column: 0});
    expect(selected).toEqual({...game, selected: {row: 0, column: 0}});
    const swapped = tapLetter(selected, {row: 1, column: 1});
    expect(swapped).toEqual({
        ...game,
        words: ["a", "at", "tea"],
        lastSwap: [
            {row: 0, column: 0},
            {row: 1, column: 1},
        ],
        numMoves: 1,
    });
    expect(isSolved(game, isWord)).toBeFalse();
    expect(isSolved(swapped, isWord)).toBeTrue();
});

test("tapping the same letter twice deselects it, and isn't a move", () => {
    const position = {row: 2, column: 1};
    expect(tapLetter(tapLetter(game, position), {...position})).toEqual(game);
});

test("words that aren't in the solution win too", () => {
    expect(isSolved({...game, words: ["a", "at", "eat"]}, isWord)).toBeTrue();
});

test("shuffling keeps the moves and the solution, and drops the selection", () => {
    const shuffled = shuffleGame({...game, numMoves: 3, selected: {row: 0, column: 0}});
    expect(shuffled).toEqual({...game, words: shuffled.words, numMoves: 3});
    expect(sortedLetters(shuffled.words)).toEqual(sortedLetters(game.solution));
});

test("the solution shows until the board changes", () => {
    const shown = showSolution({...game, numMoves: 2});
    expect(shown).toEqual({...game, words: game.solution, numMoves: 2, showingSolution: true});
    const selected = tapLetter(shown, {row: 0, column: 0});
    expect(selected.showingSolution).toBeTrue();
    expect(tapLetter(selected, {row: 1, column: 0}).showingSolution).toBeFalse();
    expect(shuffleGame(shown).showingSolution).toBeFalse();
});
