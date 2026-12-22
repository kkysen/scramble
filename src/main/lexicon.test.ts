import {expect, test} from "bun:test";
import {Lexicon, type LexiconMetadata, LexiconMetadataImpl, ShuffledWords} from "./lexicon";
import type {LexiconHandle} from "./lexicons";

class TestHandle extends LexiconMetadataImpl<LexiconMetadata> implements LexiconHandle {
    getCachedPromise(): undefined {}

    getCached(): undefined {}

    get(): never {
        throw new Error("the tests make their lexicons directly");
    }
}

function lexiconOf(words: readonly string[]): Lexicon {
    return new Lexicon(new TestHandle({name: "Test", size: {numWords: 0, numChars: 0, numBytes: 0}}), words);
}

test("words are checked in lowercase", () => {
    const check = lexiconOf(["I", "at", "", "tea"]).wordChecker();
    expect(check.word("i")).toBeTrue();
    expect(check.word("")).toBeFalse();
    expect(check.words(["i", "at", "tea"])).toBeTrue();
    expect(check.words(["i", "ta", "tea"])).toBeFalse();
});

test("the sizes stop at the first missing word length", () => {
    const lexicon = lexiconOf(["a", "at", "tea", "teams"]);
    expect(lexicon.lengths()).toEqual([1, 2, 3, 5]);
    expect(lexicon.consecutiveLengths()).toEqual([1, 2, 3]);
});

test("a board is a staircase with the same letters as its solution", () => {
    const lexicon = lexiconOf(["a", "at", "tea", "team"]);
    const {solution, shuffled} = lexicon.randomShuffledWords(4);
    expect(solution).toEqual(["a", "at", "tea", "team"]);
    expect(shuffled.map(word => word.length)).toEqual([1, 2, 3, 4]);
    expect([...shuffled.join("")].sort()).toEqual([...solution.join("")].sort());
});

test("shuffling again keeps the solution", () => {
    const words = new ShuffledWords(["a", "at", "tea"]);
    const again = words.shuffle();
    expect(words.shuffled).toBe(again);
    expect(words.solution).toEqual(["a", "at", "tea"]);
});
