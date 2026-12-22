import text from "../public/lexicons/American English.txt";
import {dailyLexiconName} from "../src/main/daily";
import {Lexicon, type LexiconMetadata, LexiconMetadataImpl} from "../src/main/lexicon";
import {lexiconIndex} from "../src/main/lexiconIndex";
import type {LexiconHandle} from "../src/main/lexicons";

/** The lexicon is part of the Worker, so there is nothing to download. */
class BundledHandle extends LexiconMetadataImpl<LexiconMetadata> implements LexiconHandle {
    getCachedPromise(): Lexicon {
        return dailyLexicon;
    }

    getCached(): Lexicon {
        return dailyLexicon;
    }

    get(): Lexicon {
        return dailyLexicon;
    }
}

/** Made once as the Worker starts, since each request gets very little CPU time. */
export const dailyLexicon: Lexicon = new Lexicon(new BundledHandle(lexiconIndex[dailyLexiconName]), text.split("\n"));
