import {expect, test} from "bun:test";
import {defaultLexiconName} from "./defaultLexicon";

test("a region's own lexicon comes before its language's", () => {
    expect(defaultLexiconName(["pt-BR"])).toBe("Brazilian");
    expect(defaultLexiconName(["en-GB"])).toBe("English");
    expect(defaultLexiconName(["de-CH"])).toBe("Swiss");
    expect(defaultLexiconName(["de-AT"])).toBe("German");
    expect(defaultLexiconName(["es-419"])).toBe("Spanish");
});

test("the case of a tag doesn't matter", () => {
    expect(defaultLexiconName(["pt-br"])).toBe("Brazilian");
});

test("languages without a lexicon are skipped", () => {
    expect(defaultLexiconName(["ja", "fr-CA", "en"])).toBe("French");
    expect(defaultLexiconName(["ja"])).toBe("English");
    expect(defaultLexiconName([])).toBe("English");
});
