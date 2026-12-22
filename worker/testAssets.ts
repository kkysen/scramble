import {dailyLexiconName} from "../src/main/daily";
import {lexiconIndex} from "../src/main/lexiconIndex";
import type {Assets} from "./freePlay";
import {splitLexicon} from "./lexiconFiles";
import {dailyLexicon} from "./words";

const files = splitLexicon(lexiconIndex[dailyLexiconName].hash, dailyLexicon.consecutiveLengths(), length =>
    dailyLexicon.wordsOfLength(length),
);

/** Only the files of American English. */
export const testAssets: Assets = {
    async fetch(url) {
        const text = files.get(new URL(url).pathname);
        return {ok: text !== undefined, text: async () => text ?? ""};
    },
};
