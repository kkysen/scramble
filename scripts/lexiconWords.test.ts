import {expect, test} from "bun:test";
import {cleanWords} from "./lexiconWords";

test("words are sorted by length, and each is there once", () => {
    expect(cleanWords(["tea", "at", "tea", "an"], {single: "a"})).toEqual(["a", "an", "at", "tea"]);
});

test("names, abbreviations, numerals, and other single letters are left out", () => {
    const words = ["b", "Paris", "kg", "xviii", "l'eau", "e-mail", "aℓ", "dix", "été", "øl", "в", "вълк", "їм", "ніс"];
    expect(cleanWords(words, {single: "à"})).toEqual(["à", "øl", "їм", "dix", "été", "ніс", "вълк"]);
});

test("a list for word games keeps its words without vowels", () => {
    expect(cleanWords(["psst", "hm", "s"], {single: "a", isForGames: true})).toEqual(["a", "hm", "psst"]);
});

test("the two ways to write an accent are the same word", () => {
    expect(cleanWords(["e\u0301te\u0301", "été"], {single: ""})).toEqual(["été"]);
});
