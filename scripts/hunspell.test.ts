import {expect, test} from "bun:test";
import {hunspellWords} from "./hunspell";

function words(aff: string, dic: readonly string[]): string[] {
    return [...hunspellWords(aff, [`${dic.length}`, ...dic].join("\n"))].sort();
}

const english = `
SET UTF-8
PFX U Y 1
PFX U 0 un .
SFX S Y 2
SFX S y ies [^aeiou]y
SFX S 0 s [^y]
SFX N N 1
SFX N 0 ness .
`;

test("suffixes replace the end of the words that they match", () => {
    expect(words(english, ["pony/S", "cat/S\tpo:noun", "dog"])).toEqual(["cat", "cats", "dog", "ponies", "pony"]);
});

test("a prefix and a suffix are used together only if both allow it", () => {
    expect(words(english, ["tie/US"])).toEqual(["tie", "ties", "untie", "unties"]);
    expect(words(english, ["fit/UN"])).toEqual(["fit", "fitness", "unfit"]);
});

test("a suffix can allow another suffix, and the same flag can be a prefix too", () => {
    const aff = "SFX A Y 1\nSFX A 0 er/B .\nSFX B Y 1\nSFX B 0 s .\nPFX A Y 1\nPFX A 0 re .";
    expect(words(aff, ["work/A"])).toEqual(["rework", "reworker", "reworkers", "work", "worker", "workers"]);
});

test("flags can be numbers, pairs of letters, or aliases", () => {
    expect(words("FLAG num\nSFX 12 Y 1\nSFX 12 0 s .", ["cat/3,12"])).toEqual(["cat", "cats"]);
    expect(words("FLAG long\nSFX S' Y 1\nSFX S' 0 s .", ["cat/L'S'"])).toEqual(["cat", "cats"]);
    expect(words("AF 2\nAF X\nAF SX\nSFX S Y 1\nSFX S 0 s .", ["cat/2"])).toEqual(["cat", "cats"]);
});

test("stems that aren't words by themselves are left out", () => {
    const aff = `NEEDAFFIX !\nONLYINCOMPOUND ?\nFORBIDDENWORD %\n${english}`;
    expect(words(aff, ["scissor/S!", "cran/S?", "cat/S", "cats/%"])).toEqual(["cat", "scissors"]);
});
