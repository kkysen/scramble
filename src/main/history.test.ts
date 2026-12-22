import {expect, test} from "bun:test";
import {type FinishedGame, finishedGame, parseFinishedGame, statsOf} from "./history";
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

test("stats are only of games with the same lexicon and size, and scores only of wins", () => {
    const win = (numMoves: number, time = 0, lexicon = "English", solution = started.solution): FinishedGame => ({
        endedAt: 5,
        lexicon,
        outcome: {result: "won", numMoves, time},
        solution,
        start: solution,
        end: solution,
    });
    const gaveUp: FinishedGame = {...win(1), outcome: {result: "gaveUp", numMoves: 1, time: 0}};
    const history = [win(12, 1000), win(9, 4000), gaveUp, win(2, 0, "French"), win(3, 0, "English", ["a", "at"])];
    const {numGames, wins, average} = statsOf(history, "English", 3);
    expect(numGames).toBe(3);
    expect(wins.map(score => score.numMoves)).toEqual([9, 12]);
    expect(average).toEqual({numMoves: 10.5, time: 2500});
    expect(statsOf(history, "English", 4)).toEqual({numGames: 0, wins: [], average: undefined});
    expect(statsOf([gaveUp], "English", 3)).toEqual({numGames: 1, wins: [], average: undefined});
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
