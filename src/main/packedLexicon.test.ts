import {expect, test} from "bun:test";
import {readFileSync} from "node:fs";
import {packWords, unpackWords} from "./packedLexicon";
import {lexiconOf} from "./testLexicon";

test("each word is packed as what differs from the one before", () => {
    expect(packWords(["cat", "dog", "cats"])).toBe("0cat\n3s\n0dog");
    expect(unpackWords("0cat\n3s\n0dog")).toEqual(["cat", "cats", "dog"]);
});

test("long words and other alphabets survive packing", () => {
    const words = ["a".repeat(60), `${"a".repeat(60)}b`, "żółw", "żółć", "їжак"];
    expect(unpackWords(packWords(words)).sort()).toEqual(words.sort());
});

test("unsorted and repeated words keep their order", () => {
    for (const words of [
        ["dog", "cat", "cats"],
        ["cat", "cat", "dog"],
    ]) {
        expect(unpackWords(packWords(words))).toEqual(words);
    }
});

test("the lexicon of the daily puzzle keeps the order of its words", () => {
    const path = new URL("../../public/lexicons/American English.txt", import.meta.url);
    const words = readFileSync(path, "utf8").split("\n");
    const original = lexiconOf(words);
    const unpacked = lexiconOf(unpackWords(packWords(words)));
    expect(unpacked.lengths()).toEqual(original.lengths());
    for (const length of original.lengths()) {
        expect(unpacked.wordsOfLength(length)).toEqual(original.wordsOfLength(length));
    }
});
