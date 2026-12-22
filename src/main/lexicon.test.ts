import {expect, test} from "bun:test";
import {lexiconOf} from "./testLexicon";

test("words are checked in lowercase", () => {
    const lexicon = lexiconOf(["I", "at", "", "tea"]);
    expect(lexicon.checkWord("i")).toBeTrue();
    expect(lexicon.checkWord("ta")).toBeFalse();
    expect(lexicon.checkWord("")).toBeFalse();
});

test("the sizes stop at the first missing word length", () => {
    const lexicon = lexiconOf(["a", "at", "tea", "teams"]);
    expect(lexicon.lengths()).toEqual([1, 2, 3, 5]);
    expect(lexicon.consecutiveLengths()).toEqual([1, 2, 3]);
});

test("a solution has one word of each length", () => {
    expect(lexiconOf(["a", "at", "tea", "team"]).randomWords(4)).toEqual(["a", "at", "tea", "team"]);
});
