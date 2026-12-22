import {Lexicon, type LexiconMetadata, LexiconMetadataImpl} from "./lexicon";
import type {LexiconHandle} from "./lexicons";

class TestHandle extends LexiconMetadataImpl<LexiconMetadata> implements LexiconHandle {
    getCachedPromise(): undefined {}

    getCached(): undefined {}

    get(): never {
        throw new Error("the tests make their lexicons directly");
    }
}

/** A lexicon for tests, which isn't downloaded. */
export function lexiconOf(words: readonly string[], name = "Test"): Lexicon {
    return new Lexicon(new TestHandle({name, size: {numWords: 0, numChars: 0, numBytes: 0}, hash: ""}), words);
}
