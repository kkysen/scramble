import {expect, test} from "bun:test";
import {shuffled, shuffledString} from "./shuffle";

test("shuffling keeps every element", () => {
    expect(shuffledString("scramble").split("").sort().join("")).toBe("abcelmrs");
    expect(shuffled([])).toEqual([]);
});

test("every permutation is about equally likely", () => {
    const numShuffles = 60_000;
    const counts = new Map<string, number>();
    for (let i = 0; i < numShuffles; i++) {
        const permutation = shuffledString("abc");
        counts.set(permutation, (counts.get(permutation) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual(["abc", "acb", "bac", "bca", "cab", "cba"]);
    for (const count of counts.values()) {
        // The standard deviation is about 91, so a fair shuffle effectively never fails this.
        expect(Math.abs(count - numShuffles / 6)).toBeLessThan(1000);
    }
});
