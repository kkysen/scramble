import {expect, test} from "bun:test";
import {finishedGame, parseFinishedGame} from "./history";
import {checkWin, giveUp, shuffleGame, startGame, swap} from "./rules";

const started = startGame(["a", "at", "tea"]);
const played = shuffleGame(swap(started, {row: 0, column: 0}, {row: 2, column: 1}));
const isWord = () => true;

test("a win keeps the first board and the winning one", () => {
    expect(finishedGame("English", checkWin(played, isWord), 5)).toEqual({
        endedAt: 5,
        lexicon: "English",
        outcome: {result: "won", numMoves: 2},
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

test("only valid finished games are read back", () => {
    const finished = finishedGame("English", giveUp(played), 5);
    expect(parseFinishedGame(JSON.parse(JSON.stringify(finished)))).toEqual(finished);
    for (const value of [
        null,
        {},
        {...finished, endedAt: "5"},
        {...finished, end: ["a"]},
        {...finished, outcome: {}},
    ]) {
        expect(parseFinishedGame(value)).toBeUndefined();
    }
});
