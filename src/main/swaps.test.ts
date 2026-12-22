import {expect, test} from "bun:test";
import {shuffled} from "./shuffle";
import {fewestSwaps} from "./swaps";

/** The fewest swaps from `from` to every other order of its letters, by trying them all. */
function allDistances(from: string): Map<string, number> {
    const distances = new Map([[from, 0]]);
    for (const [word, distance] of distances) {
        for (let i = 0; i < word.length; i++) {
            for (let j = 0; j < i; j++) {
                const letters = [...word];
                [letters[i], letters[j]] = [letters[j] ?? "", letters[i] ?? ""];
                const next = letters.join("");
                if (!distances.has(next)) {
                    // Maps go on to entries added while looping, so this is a breadth-first search.
                    distances.set(next, distance + 1);
                }
            }
        }
    }
    return distances;
}

test("the fewest swaps are the same as from trying them all", () => {
    for (const from of ["abcdef", "aabbcd", "aabbcc", "aaabbc", "abcabca"]) {
        for (const [to, distance] of allDistances(from)) {
            expect(fewestSwaps([from], [to])).toBe(distance);
        }
    }
});

test("repeated letters are split into the most loops", () => {
    // a → b → c → a and a → d → c → a, which could also be fewer, longer loops.
    expect(fewestSwaps(["abcadc"], ["bcadca"])).toBe(4);
});

test("letters are whole characters, on any row", () => {
    expect(fewestSwaps(["ß", "aé"], ["a", "éß"])).toBe(2);
});

test("boards with different letters are an error", () => {
    expect(() => fewestSwaps(["ab"], ["ac"])).toThrow(RangeError);
});

test("a huge board doesn't take forever", () => {
    const board = [..."etaoinshrdlucmfwypvbgk".repeat(6)];
    const swaps = fewestSwaps([board.join("")], [shuffled(board).join("")]);
    expect(swaps).toBeGreaterThan(board.length / 3);
    expect(swaps).toBeLessThan(board.length);
});
