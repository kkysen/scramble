import {expect, test} from "bun:test";
import type {FinishedGame} from "./history";
import {exportGames, parseExport} from "./historyFile";

const game: FinishedGame = {
    endedAt: 1_700_000_000_000,
    lexicon: "English",
    outcome: {result: "won", numMoves: 3, time: 12_345},
    solution: ["a", "at", "tea"],
    start: ["t", "ea", "ata"],
    end: ["a", "at", "eat"],
};

test("exported games are read back", () => {
    const games = [game, {...game, endedAt: 1_700_000_001_000}];
    const text = exportGames(games);
    expect(text).toContain('"endedAt":"2023-11-14T22:13:20.000Z"');
    expect(parseExport(text)).toEqual({games, numUnread: 0});
    expect(parseExport(exportGames([]))).toEqual({games: [], numUnread: 0});
});

test("games that were edited into nonsense are only counted", () => {
    const text = JSON.stringify({
        games: [
            {...game, endedAt: "2023-11-14T22:13:20.000Z"},
            null,
            {...game, endedAt: "yesterday"},
            {...game, endedAt: "2023-11-14T22:13:20.000Z", end: ["a", "at", "tee"]},
            // These would break up how games are saved.
            {...game, endedAt: "2023-11-14T22:13:20.000Z", solution: [","], start: [","], end: [","]},
        ],
    });
    expect(parseExport(text)).toEqual({games: [game], numUnread: 4});
});

test("other files aren't read", () => {
    for (const text of ["", "hello", "null", "[]", '{"games": 5}']) {
        expect(parseExport(text)).toBeUndefined();
    }
});
