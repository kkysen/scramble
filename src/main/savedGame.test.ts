import {expect, test} from "bun:test";
import {giveUp, shuffleGame, startGame, swap, tapLetter} from "./rules";
import {parseGame} from "./savedGame";

const started = startGame(["a", "at", "tea"]);
const game = shuffleGame(swap(started, {row: 0, column: 0}, {row: 2, column: 1}));

function reload(value: unknown): unknown {
    return JSON.parse(JSON.stringify(value));
}

test("a saved game is the same, but for the selection and the last swap", () => {
    expect(parseGame(reload(game))).toEqual(game);
    const swapped = swap(game, {row: 1, column: 0}, {row: 2, column: 2});
    const selected = tapLetter(swapped, {row: 0, column: 0});
    expect(parseGame(reload(selected))).toEqual({...swapped, lastSwap: undefined});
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
        {...game, showingSolution: false},
        {...game, outcome: null},
        {...game, outcome: {result: "lost", numMoves: 1}},
        {...game, outcome: {result: "won"}},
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
