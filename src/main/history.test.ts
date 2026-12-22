import {expect, test} from "bun:test";
import {type FinishedGame, finishedGame, type HistoryOrder, parseFinishedGame, sortHistory, statsOf} from "./history";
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

test("games sort by fewest moves or fastest, with the other breaking ties, and the ones given up on last", () => {
    const finished = (endedAt: number, result: "won" | "gaveUp", numMoves: number, time: number): FinishedGame => ({
        endedAt,
        lexicon: "English",
        outcome: {result, numMoves, time},
        solution: started.solution,
        start: started.words,
        end: started.words,
    });
    const history = [
        finished(5, "gaveUp", 1, 1000),
        finished(4, "won", 9, 5000),
        // The same whole second as the last one.
        finished(3, "won", 7, 5900),
        finished(2, "won", 7, 8000),
        finished(1, "won", 12, 2000),
    ];
    const sorted = (order: HistoryOrder) => sortHistory(history, order).map(game => game.endedAt);
    expect(sorted("newest")).toEqual([5, 4, 3, 2, 1]);
    expect(sorted("moves")).toEqual([3, 2, 4, 1, 5]);
    expect(sorted("time")).toEqual([1, 3, 4, 2, 5]);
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
