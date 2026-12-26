import {expect, test} from "bun:test";
import {describeReports, reportsQuery, type ReportedWord} from "./describeReports";
import {type Bindings, handle} from "./api";
import {testAssets} from "./testAssets";
import {TestDatabase} from "./testDatabase";

function makeEnv(success = true): Bindings & {readonly DB: TestDatabase} {
    const allow = {limit: async () => ({success: true})};
    return {
        DB: new TestDatabase(),
        JOIN_LIMIT: allow,
        SUBMIT_LIMIT: allow,
        GAME_LIMIT: allow,
        REPORT_LIMIT: {limit: async () => ({success})},
        ASSETS: testAssets,
    };
}

const missing = {lexicon: "English", word: "zzqxk", isInLexicon: false, note: ""};

/** Returns the error's code, if there is one. */
async function report(env: Bindings, body: object): Promise<string | undefined> {
    const request = new Request("https://worker.test/words/reports", {method: "POST", body: JSON.stringify(body)});
    const response = await handle(request, env, Date.parse("2026-12-25T12:00:00Z"));
    const text = await response.text();
    return text === "" ? undefined : JSON.parse(text).error.code;
}

function list({DB}: {readonly DB: TestDatabase}): string {
    return describeReports(DB.sqlite.query(reportsQuery).all() as ReportedWord[]);
}

test("reported words are listed with their notes, the most reported first", async () => {
    const env = makeEnv();
    expect(list(env)).toBe("No words have been reported.");
    const present = {lexicon: "English", word: "tea", isInLexicon: true, note: " it's\n\u001b[31mred  "};
    expect(await report(env, present)).toBeUndefined();
    expect(await report(env, missing)).toBeUndefined();
    expect(await report(env, {...missing, word: " ZZQXK ", note: "a sound"})).toBeUndefined();
    expect(list(env)).toBe(
        [
            "2x zzqxk (English): should be a word?",
            "    https://en.wiktionary.org/wiki/Special:Search?search=zzqxk&go=Go#English",
            "    - a sound",
            "",
            "1x tea (English): not a word?",
            "    https://en.wiktionary.org/wiki/Special:Search?search=tea&go=Go#English",
            "    - it's [31mred",
        ].join("\n"),
    );
});

test("wrong reports aren't kept", async () => {
    const env = makeEnv();
    const cases: readonly [object, string][] = [
        [{lexicon: "Klingon"}, "invalidLexicon"],
        [{word: "two words"}, "invalidWord"],
        [{word: "a".repeat(65)}, "invalidWord"],
        [{word: 1}, "invalidWord"],
        [{isInLexicon: 0}, "invalidReport"],
        [{note: undefined}, "invalidNote"],
        [{note: "a".repeat(201)}, "invalidNote"],
        [{isInLexicon: true}, "lexiconChanged"],
        [{word: "tea"}, "lexiconChanged"],
    ];
    for (const [change, code] of cases) {
        expect(await report(env, {...missing, ...change})).toBe(code);
    }
    expect(await report({...env, REPORT_LIMIT: {limit: async () => ({success: false})}}, missing)).toBe(
        "tooManyRequests",
    );
    expect(list(env)).toBe("No words have been reported.");
});
