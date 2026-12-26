import {expect, test} from "bun:test";
import {
    canUndo,
    checkWin,
    firstBoard,
    type GameState,
    giveUp,
    isSolved,
    reset,
    shuffleGame,
    startGame,
    swap,
    tapLetter,
    undo,
} from "./rules";

const solution = ["a", "at", "tea", "team"];

const game: GameState = {
    solution: ["a", "at", "tea"],
    words: ["t", "aa", "tea"],
    selected: undefined,
    lastSwap: undefined,
    steps: [],
    undoneShuffles: [],
    numMoves: 0,
    time: 0,
    outcome: undefined,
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
        steps: [
            {
                words: game.words,
                numMoves: 0,
                swap: [
                    {row: 0, column: 0},
                    {row: 1, column: 1},
                ],
            },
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

test("shuffling costs a move, keeps the solution, and drops the selection", () => {
    const shuffled = shuffleGame({...game, numMoves: 3, selected: {row: 0, column: 0}});
    expect(shuffled).toMatchObject({solution: game.solution, selected: undefined, numMoves: 4});
    expect(sortedLetters(shuffled.words)).toEqual(sortedLetters(game.solution));
});

const a = {row: 0, column: 0};
const b = {row: 1, column: 1};

test("giving up shows the solution, and ends the game once", () => {
    const gaveUp = giveUp({...game, numMoves: 2, time: 1500});
    expect(gaveUp).toMatchObject({words: game.solution, outcome: {result: "gaveUp", numMoves: 2, time: 1500}});
    expect(giveUp(gaveUp)).toBe(gaveUp);
    expect(checkWin(gaveUp, isWord)).toBe(gaveUp);
});

test("a solved board wins, and the score stays", () => {
    expect(checkWin(game, isWord)).toBe(game);
    const won = checkWin({...swap(game, a, b), time: 1500}, isWord);
    expect(won.outcome).toEqual({result: "won", numMoves: 1, time: 1500});
    const later = checkWin(swap(swap(won, a, b), a, b), isWord);
    expect(later.numMoves).toBe(3);
    expect(later.outcome).toEqual({result: "won", numMoves: 1, time: 1500});
    expect(checkWin(shuffleGame(won), isWord).outcome).toEqual({result: "won", numMoves: 1, time: 1500});
    expect(giveUp(won)).toBe(won);
});

test("mid-game, only shuffles can be undone, one at a time", () => {
    expect(canUndo(game)).toBeFalse();
    const swapped = swap(game, a, b);
    expect(canUndo(swapped)).toBeFalse();
    expect(undo(swapped)).toBe(swapped);
    const once = shuffleGame(swapped);
    const twice = shuffleGame(once);
    expect(twice.numMoves).toBe(3);
    expect(canUndo(twice)).toBeTrue();
    expect(undo(twice)).toEqual({...once, undoneShuffles: [twice.words]});
    expect(undo(undo(twice))).toEqual({...swapped, lastSwap: undefined, undoneShuffles: [twice.words, once.words]});
    expect(canUndo(undo(undo(twice)))).toBeFalse();
});

test("shuffling after undoing shuffles gives the same boards again, until a swap", () => {
    const start = startGame(["a", "at", "tea", "team", "steam", "stream", "streams"]);
    const once = shuffleGame(start);
    const twice = shuffleGame(once);
    // The odds of the same board twice by chance are negligible.
    expect(twice.words).not.toEqual(once.words);
    const undone = undo(undo(twice));
    expect(shuffleGame(undone).words).toEqual(once.words);
    expect(shuffleGame(shuffleGame(undone))).toEqual(twice);
    expect(shuffleGame(twice).words).not.toEqual(twice.words);
    expect(shuffleGame(swap(undone, a, b)).words).not.toEqual(once.words);
});

test("the first board is still known, whatever happens after", () => {
    expect(firstBoard(game)).toBe(game.words);
    const later = giveUp(shuffleGame(swap(game, a, {row: 2, column: 1})));
    expect(firstBoard(later)).toBe(game.words);
});

test("resetting starts over from the first board, but keeps the time", () => {
    const played = {...shuffleGame(swap(game, a, {row: 2, column: 1})), time: 1500, selected: a};
    expect(reset(played)).toEqual({...game, time: 1500, undoneShuffles: [played.words]});
    expect(reset(game)).toEqual(game);
});

test("shuffling after a reset gives the same boards again", () => {
    const start = startGame(["a", "at", "tea", "team", "steam", "stream", "streams"]);
    const once = shuffleGame(start);
    const twice = shuffleGame(swap(once, a, b));
    const thrice = shuffleGame(twice);
    let again = reset(undo(thrice));
    for (const {words} of [once, twice, thrice]) {
        again = shuffleGame(again);
        expect(again.words).toEqual(words);
    }
});

test("resetting a game that has ended keeps its outcome", () => {
    const won = checkWin({...swap(game, a, b), time: 1500}, isWord);
    const again = reset(won);
    expect(again).toEqual({...game, time: 1500, outcome: won.outcome});
    expect(checkWin(swap(swap(swap(again, a, b), a, b), a, b), isWord).outcome).toEqual(won.outcome);
    // The solution isn't a shuffle to get again.
    expect(reset(giveUp(game)).undoneShuffles).toEqual([]);
});

test("undoing giving up doesn't make Shuffle give the solution", () => {
    expect(undo(giveUp(game)).undoneShuffles).toEqual([]);
});

test("after the end, everything can be undone, but not the outcome", () => {
    const ended = giveUp(swap(game, a, b));
    const later = shuffleGame(swap(ended, a, b));
    let undone = later;
    for (const words of [swap(ended, a, b).words, ended.words, swap(game, a, b).words, game.words]) {
        expect(canUndo(undone)).toBeTrue();
        undone = undo(undone);
        expect(undone.words).toEqual(words);
        expect(undone.outcome).toEqual({result: "gaveUp", numMoves: 1, time: 0});
    }
    expect(undone.numMoves).toBe(0);
    expect(canUndo(undone)).toBeFalse();
});
