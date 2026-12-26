import {lexiconIndex} from "../src/main/lexiconIndex";
import {maxNoteLength, parseWord, type WordReport} from "../src/main/wordReport";
import {ApiError} from "./apiError";
import type {Database} from "./store";

function parseNote(value: unknown): string {
    if (typeof value !== "string") {
        throw new ApiError(400, "invalidNote", "the note must be text");
    }
    // Without control characters, since these are read in a terminal.
    const note = value.normalize("NFC").replace(/\s+/gu, " ").replace(/\p{C}/gu, "").trim();
    if (note.length > maxNoteLength) {
        throw new ApiError(400, "invalidNote", `the note can have at most ${maxNoteLength} characters`);
    }
    return note;
}

export function parseReport({lexicon, word: text, isInLexicon, note}: {readonly [key: string]: unknown}): WordReport {
    if (typeof lexicon !== "string" || !Object.hasOwn(lexiconIndex, lexicon)) {
        throw new ApiError(400, "invalidLexicon", "there is no such lexicon");
    }
    const word = typeof text === "string" ? parseWord(text) : undefined;
    if (word === undefined) {
        throw new ApiError(400, "invalidWord", "the word can only have letters");
    }
    if (typeof isInLexicon !== "boolean") {
        throw new ApiError(400, "invalidReport", "it must say whether the word is in the lexicon");
    }
    return {lexicon, word, isInLexicon, note: parseNote(note)};
}

/** Keep a report, sent at the time `now`. */
export async function addReport(db: Database, {lexicon, word, isInLexicon, note}: WordReport, now: number) {
    await db
        .prepare("INSERT INTO word_reports (lexicon, word, in_lexicon, note, day) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(lexicon, word, isInLexicon ? 1 : 0, note, Math.floor(now / 86_400_000))
        .first();
}
