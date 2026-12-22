import {expect, test} from "bun:test";
import {defaultLexiconName} from "./defaultLexicon";

test("a region's own lexicon comes before its language's", () => {
    expect(defaultLexiconName(["en-GB"])).toBe("British English");
    expect(defaultLexiconName(["en-AU"])).toBe("American English");
    expect(defaultLexiconName(["de-CH"])).toBe("Swiss");
    expect(defaultLexiconName(["de-AT"])).toBe("Ngerman");
    expect(defaultLexiconName(["es-419"])).toBe("Spanish");
});

test("the case of a tag doesn't matter", () => {
    expect(defaultLexiconName(["pt-br"])).toBe("Brazilian");
});

test("languages without a lexicon are skipped", () => {
    expect(defaultLexiconName(["ja", "fr-CA", "en"])).toBe("French");
    expect(defaultLexiconName(["ja"])).toBe("American English");
    expect(defaultLexiconName([])).toBe("American English");
});
