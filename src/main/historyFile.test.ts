import {expect, spyOn, test} from "bun:test";
import type {FinishedGame} from "./history";
import {compress, exportGames, parseExport, readText} from "./historyFile";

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
    const daily = {...game, daily: "2023-11-14"};
    expect(parseExport(exportGames([daily]))).toEqual({games: [daily], numUnread: 0});
    expect(parseExport(exportGames([]))).toEqual({games: [], numUnread: 0});
});

test("a compressed file is much smaller, and is read back like a plain one", async () => {
    const text = exportGames(Array.from({length: 100}, (_, i) => ({...game, endedAt: i * 1000})));
    const compressed = await compress(text);
    expect(compressed.size).toBeLessThan(text.length / 10);
    expect(await readText(compressed)).toBe(text);
    expect(await readText(new Blob([text]))).toBe(text);
});

test("a compressed file that was cut short isn't read", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const compressed = await compress(exportGames([game]));
    expect(await readText(compressed.slice(0, 50))).toBeUndefined();
    warn.mockRestore();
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
