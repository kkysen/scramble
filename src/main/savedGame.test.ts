import {expect, test} from "bun:test";
import {giveUp, reset, shuffleGame, startGame, swap, tapLetter, undo} from "./rules";
import {parseGame} from "./savedGame";

const started = startGame(["a", "at", "tea"]);
const game = {...shuffleGame(swap(started, {row: 0, column: 0}, {row: 2, column: 1})), time: 1500};

function reload(value: unknown): unknown {
    return JSON.parse(JSON.stringify(value));
}

test("a saved game is the same, but for the selection and the last swap", () => {
    expect(parseGame(reload(game))).toEqual(game);
    const swapped = swap(game, {row: 1, column: 0}, {row: 2, column: 2});
    const selected = tapLetter(swapped, {row: 0, column: 0});
    expect(parseGame(reload(selected))).toEqual({...swapped, lastSwap: undefined});
});

test("resets are kept", () => {
    expect(parseGame(reload(reset(game)))).toEqual(reset(game));
});

test("undone shuffles are kept", () => {
    const undone = undo(game);
    expect(parseGame(reload(undone))).toEqual({...undone, lastSwap: undefined});
});

test("a finished game keeps its outcome", () => {
    const ended = giveUp(game);
    expect(parseGame(reload(ended))).toEqual(ended);
});

test("anything else isn't a game", () => {
    for (const value of [
        undefined,
        null,
        "game",
        {},
        {...game, solution: []},
        {...game, words: ["a", "at"]},
        {...game, words: ["b", "at", "tea"]},
        {...game, words: ["at", "a", "tea"]},
        {...game, numMoves: -1},
        {...game, time: undefined},
        {...game, undoneShuffles: undefined},
        {...game, outcome: null},
        {...game, outcome: {result: "lost", numMoves: 1, time: 0}},
        {...game, outcome: {result: "won", numMoves: 1}},
        {...game, undoneShuffles: [["a"]]},
        {...game, steps: undefined},
        {...game, steps: [{}]},
        {...game, steps: [{...game.steps[0], swap: [{row: 0, column: 0}]}]},
        {
            ...game,
            steps: [
                {
                    ...game.steps[0],
                    swap: [
                        {row: 0, column: 0},
                        {row: 1, column: 2},
                    ],
                },
            ],
        },
    ]) {
        expect(parseGame(value)).toBeUndefined();
    }
});
