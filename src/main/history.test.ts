import {expect, test} from "bun:test";
import {type FinishedGame, finishedGame, parseFinishedGame, winningScores} from "./history";
import {checkWin, giveUp, shuffleGame, startGame, swap} from "./rules";

const started = startGame(["a", "at", "tea"]);
const played = shuffleGame(swap(started, {row: 0, column: 0}, {row: 2, column: 1}));
const isWord = () => true;

test("a win keeps the first board and the winning one", () => {
    expect(finishedGame("English", checkWin(played, isWord), 5)).toEqual({
        endedAt: 5,
        lexicon: "English",
        outcome: {result: "won", numMoves: 2, time: 0},
        solution: started.solution,
        start: started.words,
        end: played.words,
    });
});

test("giving up keeps the board that was given up on", () => {
    expect(finishedGame("English", giveUp(played), 5)).toMatchObject({start: started.words, end: played.words});
    expect(finishedGame("English", giveUp(started), 5)).toMatchObject({start: started.words, end: started.words});
});

test("unfinished games, and ones that started solved, aren't kept", () => {
    expect(finishedGame("English", played, 5)).toBeUndefined();
    expect(finishedGame("English", checkWin(started, isWord), 5)).toBeUndefined();
});

test("scores are only of wins with the same lexicon and size, best first", () => {
    const win = (numMoves: number, lexicon = "English", solution = started.solution): FinishedGame => ({
        endedAt: 5,
        lexicon,
        outcome: {result: "won", numMoves, time: 0},
        solution,
        start: solution,
        end: solution,
    });
    const gaveUp: FinishedGame = {...win(1), outcome: {result: "gaveUp", numMoves: 1, time: 0}};
    const history = [win(12), win(9), gaveUp, win(2, "French"), win(3, "English", ["a", "at"])];
    expect(winningScores(history, "English", 3).map(score => score.numMoves)).toEqual([9, 12]);
    expect(winningScores(history, "English", 4)).toEqual([]);
});

test("only valid finished games are read back", () => {
    const finished = finishedGame("English", giveUp(played), 5);
    expect(parseFinishedGame(JSON.parse(JSON.stringify(finished)))).toEqual(finished);
    for (const value of [
        null,
        {},
        {...finished, endedAt: "5"},
        {...finished, end: ["a"]},
        {...finished, outcome: {}},
        // From before there was a timer.
        {...finished, outcome: {result: "won", numMoves: 1}},
    ]) {
        expect(parseFinishedGame(value)).toBeUndefined();
    }
});
