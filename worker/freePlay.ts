import {lexiconIndex} from "../src/main/lexiconIndex";
import type {LexiconMetadata} from "../src/main/lexicon";
import type {Outcome} from "../src/main/rules";
import {dealSeeded} from "../src/main/seeded";
import {type BoardKind, type DealtGame, minRankedSize} from "../src/main/standings";
import type {Submission} from "../src/main/submission";
import {ApiError} from "./apiError";
import {fileOf, indexPath, type LexiconFiles, wordsPath} from "./lexiconFiles";
import {countedMoves, replay, wrongResult} from "./replay";
import {maxDealtAhead} from "./standings";

/** The files stored along with the Worker. */
export interface Assets {
    fetch(url: string): Promise<{readonly ok: boolean; text(): Promise<string>}>;
}

/** The free plan allows 50 for each request, and the database and the first check of a board need some too. */
const maxFilesToDeal = 36;

export function parseKind(lexicon: unknown, size: unknown): BoardKind {
    if (typeof lexicon !== "string" || !Object.hasOwn(lexiconIndex, lexicon)) {
        throw new ApiError(400, "invalidLexicon", "there is no such lexicon");
    }
    if (typeof size !== "number" || !Number.isInteger(size) || size < minRankedSize) {
        throw new ApiError(400, "invalidSize", `the size must be a whole number from ${minRankedSize}`);
    }
    return {lexicon, size};
}

/** The words of one lexicon, reading only the files needed. Make a new one for each request. */
export class Words {
    private readonly hash: string;
    private readonly files = new Map<string, Promise<string>>();

    constructor(
        private readonly assets: Assets,
        lexicon: string,
    ) {
        const metadata: LexiconMetadata | undefined = Object.values(lexiconIndex).find(({name}) => name === lexicon);
        if (!metadata) {
            throw new Error(`there is no lexicon ${lexicon}`);
        }
        this.hash = metadata.hash;
    }

    private read(path: string): Promise<string> {
        let text = this.files.get(path);
        if (!text) {
            text = (async () => {
                // Only the path matters.
                const response = await this.assets.fetch(`https://assets.local${path}`);
                if (!response.ok) {
                    throw new Error(`${path} is missing`);
                }
                return await response.text();
            })();
            this.files.set(path, text);
        }
        return text;
    }

    async numFiles(): Promise<readonly number[]> {
        return (JSON.parse(await this.read(indexPath(this.hash))) as LexiconFiles).numFiles;
    }

    async has(word: string): Promise<boolean> {
        const numFiles = (await this.numFiles())[word.length - 1];
        if (!numFiles) {
            return false;
        }
        const text = await this.read(wordsPath(this.hash, word.length, fileOf(word, numFiles)));
        return `\n${text}\n`.includes(`\n${word}\n`);
    }

    /** Files differ slightly in how many words they have, so some words are very slightly likelier. */
    async random(length: number): Promise<string> {
        const numFiles = (await this.numFiles())[length - 1] ?? 0;
        const text = await this.read(wordsPath(this.hash, length, Math.floor(Math.random() * numFiles)));
        const words = text.split("\n");
        const word = words[Math.floor(Math.random() * words.length)];
        if (!word) {
            throw new Error(`there are no words of length ${length}`);
        }
        return word;
    }
}

/** The longest first, since those are the least likely to be words, to stop early. */
async function isSolved(words: Words, board: readonly string[]): Promise<boolean> {
    for (const word of [...board].reverse()) {
        if (!(await words.has(word))) {
            return false;
        }
    }
    return true;
}

async function dealGame(words: Words, size: number): Promise<Omit<DealtGame, "number">> {
    const solution = await Promise.all(Array.from({length: size}, (_, i) => words.random(i + 1)));
    // One that starts solved couldn't be played. Small ones often do.
    // But if there's nothing else, an unlucky one is better than none.
    let seed = crypto.randomUUID();
    for (let attempt = 0; attempt < 20 && (await isSolved(words, dealSeeded(solution, seed).words)); attempt++) {
        seed = crypto.randomUUID();
    }
    return {seed, solution};
}

/** Deal enough games to go with the `numWaiting` there already are. */
export async function dealGames(words: Words, size: number, numWaiting: number): Promise<Omit<DealtGame, "number">[]> {
    const numAtOnce = Math.max(1, Math.floor(maxFilesToDeal / size));
    const numMissing = Math.max(0, maxDealtAhead - numWaiting);
    return await Promise.all(Array.from({length: Math.min(numAtOnce, numMissing)}, () => dealGame(words, size)));
}

/** Play the moves again from the start of a game, and throw if they don't give that result. */
export async function checkGame(
    words: Words,
    {seed, solution}: DealtGame,
    {result, moves, time}: Submission,
): Promise<Outcome> {
    const numMoves = countedMoves(moves);
    const board = replay(dealSeeded(solution, seed), seed, moves);
    if (result === "won") {
        if (numMoves === 0) {
            throw wrongResult("the game wasn't played");
        }
        const found = await Promise.all(board.map(word => words.has(word)));
        if (!found.every(Boolean)) {
            throw wrongResult("the moves don't solve the puzzle");
        }
    }
    return {result, numMoves, time};
}
