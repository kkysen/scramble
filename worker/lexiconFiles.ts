import {hash} from "../src/main/random";
import {range} from "../src/main/range";

/** About 30 KB of words, which is quick to search, and few enough files for the 20,000 of the free plan. */
export const wordsPerFile = 2000;

/** How a lexicon is split into files. */
export interface LexiconFiles {
    /** How many files the words of each length are split into, from length 1 up to the first with no words. */
    readonly numFiles: readonly number[];
}

/** The lexicon's hash is in the path, so a changed lexicon never mixes with the old one. */
export function indexPath(lexiconHash: string): string {
    return `/${lexiconHash}/index.json`;
}

export function wordsPath(lexiconHash: string, length: number, file: number): string {
    return `/${lexiconHash}/${length}/${file}.txt`;
}

/** Which of `numFiles` files a word is in. */
export function fileOf(word: string, numFiles: number): number {
    return hash(word) % numFiles;
}

/** Split a lexicon into files, by path, so that checking a word reads only one small file. */
export function splitLexicon(
    lexiconHash: string,
    lengths: readonly number[],
    wordsOfLength: (length: number) => readonly string[],
): Map<string, string> {
    const files = new Map<string, string>();
    const numFiles = lengths.map(length => Math.ceil(wordsOfLength(length).length / wordsPerFile));
    lengths.forEach((length, i) => {
        const parts: string[][] = range({stop: numFiles[i] ?? 0}).map(() => []);
        for (const word of wordsOfLength(length)) {
            parts[fileOf(word, parts.length)]?.push(word);
        }
        parts.forEach((words, file) => files.set(wordsPath(lexiconHash, length, file), words.join("\n")));
    });
    const index: LexiconFiles = {numFiles};
    files.set(indexPath(lexiconHash), JSON.stringify(index));
    return files;
}
