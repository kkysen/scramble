import {expect, test} from "bun:test";
import {type FinishedGame, parseFinishedGame} from "./history";
import {packGame, unpackGame} from "./historyPacking";

const solution = ["a", "at", "tea"];
const game = (changes: Partial<FinishedGame>): FinishedGame => ({
    endedAt: 1_700_000_000_000,
    lexicon: "English",
    outcome: {result: "won", numMoves: 40, time: 12_345},
    solution,
    start: ["t", "ea", "ata"],
    end: solution,
    ...changes,
});

test.each([
    ["a win with the hidden words", game({})],
    ["a win with other words", game({end: ["a", "ta", "eat"]})],
    ["a daily puzzle", game({daily: "2026-12-22"})],
    ["a game given up on", game({outcome: {result: "gaveUp", numMoves: 0, time: 0}, end: ["t", "ea", "ata"]})],
    [
        "letters outside of ASCII",
        game({solution: ["å", "på", "𝔤år"], start: ["p", "å𝔤", "årå"], end: ["å", "på", "𝔤år"]}),
    ],
])("%s survives packing", (_, finished) => {
    expect(parseFinishedGame(unpackGame("English", packGame(finished)))).toEqual(finished);
});

test("the milliseconds of when it ended are left out, but not those of how long it took", () => {
    const packed = packGame(game({endedAt: 1_700_000_000_999}));
    expect(packed).toBe("s44we8,w,14,9ix,aattea,teaata,");
    expect(unpackGame("English", packed)).toMatchObject({endedAt: 1_700_000_000_000, outcome: {time: 12_345}});
});

test("junk isn't read", () => {
    const packed = packGame(game({}));
    for (const junk of [
        "",
        packed.replace("9ix", "12!"),
        packed.replace(",w,", ",x,"),
        packed.replace(",14,", ",,"),
        packed.replace("teaata", "teaat"),
        `${packed},`,
        `${packed},12!`,
        `${packed},g5g,`,
    ]) {
        expect(parseFinishedGame(unpackGame("English", junk))).toBeUndefined();
    }
});
