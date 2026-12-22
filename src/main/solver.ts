import {fewestSwaps} from "./swaps";

export interface Puzzle {
    /** The board that the game started with. */
    readonly board: readonly string[];
    /** Words that solve it. */
    readonly solution: readonly string[];
    /** For each row, the words that its letters could be, from `wordsToTry`. */
    readonly words: readonly (readonly string[])[];
}

export interface Answer {
    /** How many ways there are to solve the board, or at least this many if it ran out of time. */
    readonly numSolutions: number;
    readonly countedAll: boolean;
    /** The fewest swaps to any of them, or if it ran out of time, the fewest that it found. */
    readonly fewestMoves: number;
    readonly isFewest: boolean;
}

function countLetters(word: string): Map<string, number> {
    const counts = new Map<string, number>();
    for (const letter of word) {
        counts.set(letter, (counts.get(letter) ?? 0) + 1);
    }
    return counts;
}

/** The words of each row's length that can be spelled with the letters of the board. */
export function wordsToTry(
    board: readonly string[],
    wordsOfLength: (length: number) => readonly string[],
): readonly (readonly string[])[] {
    const letters = countLetters(board.join(""));
    return board.map(row =>
        wordsOfLength(row.length).filter(word => {
            // Most words have a letter that isn't there at all, so check that first, since it's faster.
            for (const letter of word) {
                if (!letters.has(letter)) {
                    return false;
                }
            }
            return [...countLetters(word)].every(([letter, count]) => count <= (letters.get(letter) ?? 0));
        }),
    );
}

class OutOfTime extends Error {}

/** Throws once `maxTime` milliseconds have passed. */
function timer(maxTime: number): () => void {
    const end = performance.now() + maxTime;
    let numCalls = 0;
    return () => {
        if ((++numCalls & 0xff) === 0 && performance.now() > end) {
            throw new OutOfTime();
        }
    };
}

/** Run `search`, and return whether it finished in time. */
function finishes(search: () => void): boolean {
    try {
        search();
        return true;
    } catch (e) {
        if (e instanceof OutOfTime) {
            return false;
        }
        throw e;
    }
}

/** Take the letters of `word` out of `left`, and return whether they were all there. */
function take(left: Map<string, number>, word: string): boolean {
    let hasAll = true;
    for (const letter of word) {
        const count = (left.get(letter) ?? 0) - 1;
        left.set(letter, count);
        hasAll &&= count >= 0;
    }
    return hasAll;
}

function putBack(left: Map<string, number>, word: string) {
    for (const letter of word) {
        left.set(letter, (left.get(letter) ?? 0) + 1);
    }
}

/** Count the ways to fill every row, from the longest, remembering the counts for the same letters left over. */
function countSolutions({board, words}: Puzzle, maxTime: number): Pick<Answer, "numSolutions" | "countedAll"> {
    const checkTime = timer(maxTime);
    const left = countLetters(board.join(""));
    const known = new Map<string, number>();
    let numSolutions = 0;

    function count(row: number): number {
        const candidates = words[row];
        if (!candidates) {
            return 1;
        }
        const key = [...left.values()].join();
        const knownCount = known.get(key);
        if (knownCount !== undefined) {
            return knownCount;
        }
        let total = 0;
        for (const word of candidates) {
            checkTime();
            if (take(left, word)) {
                const found = count(row - 1);
                total += found;
                if (row === board.length - 1) {
                    numSolutions += found;
                }
            }
            putBack(left, word);
        }
        known.set(key, total);
        return total;
    }

    const countedAll = finishes(() => count(board.length - 1));
    // At least the hidden words are one.
    return {numSolutions: Math.max(numSolutions, 1), countedAll};
}

/** Try every solution, except where too many letters are out of place to beat the best one so far. */
function findFewestMoves({board, solution, words}: Puzzle, maxTime: number): Pick<Answer, "fewestMoves" | "isFewest"> {
    const checkTime = timer(maxTime);
    const left = countLetters(board.join(""));
    let fewestMoves = fewestSwaps(board, solution);

    // The words of each row with how many letters would be out of place, fewest first.
    const candidates = board.map((row, i) =>
        (words[i] ?? [])
            .map(word => ({word, numWrong: [...word].filter((letter, j) => letter !== row[j]).length}))
            .sort((a, b) => a.numWrong - b.numWrong),
    );
    // The fewest letters out of place in all the rows before each one.
    const minWrongBefore = [0];
    for (const [i, row] of candidates.entries()) {
        minWrongBefore.push((minWrongBefore[i] ?? 0) + (row[0]?.numWrong ?? 0));
    }

    const chosen: string[] = [...board];

    function search(row: number, numWrongAfter: number) {
        if (row < 0) {
            fewestMoves = Math.min(fewestMoves, fewestSwaps(board, chosen));
            return;
        }
        for (const {word, numWrong} of candidates[row] ?? []) {
            checkTime();
            // A swap puts at most two letters in place.
            const minWrong = numWrongAfter + numWrong + (minWrongBefore[row] ?? 0);
            if (Math.ceil(minWrong / 2) >= fewestMoves) {
                break;
            }
            if (take(left, word)) {
                chosen[row] = word;
                search(row - 1, numWrongAfter + numWrong);
            }
            putBack(left, word);
        }
    }

    const isFewest = finishes(() => search(board.length - 1, 0));
    return {fewestMoves, isFewest};
}

/** Count the ways to solve a board and find the fewest moves, for up to `maxTime` milliseconds. */
export function solve(puzzle: Puzzle, maxTime: number): Answer {
    return {...countSolutions(puzzle, maxTime / 2), ...findFewestMoves(puzzle, maxTime / 2)};
}
