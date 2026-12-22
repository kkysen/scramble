import {expect, test} from "bun:test";
import {displayLetter, swapLetters} from "./letters";

test("letters are shown in uppercase, each as one letter", () => {
    expect([..."aéłїß"].map(displayLetter)).toEqual(["A", "É", "Ł", "Ї", "ẞ"]);
});

test("letters swap within a row and between rows", () => {
    const words = ["a", "bc", "def"];
    expect(swapLetters(words, {row: 0, column: 0}, {row: 2, column: 1})).toEqual(["e", "bc", "daf"]);
    expect(swapLetters(words, {row: 2, column: 0}, {row: 2, column: 2})).toEqual(["a", "bc", "fed"]);
    expect(words).toEqual(["a", "bc", "def"]);
});

test("swapping with a missing letter throws", () => {
    expect(() => swapLetters(["a", "bc"], {row: 0, column: 0}, {row: 1, column: 2})).toThrow(RangeError);
});
