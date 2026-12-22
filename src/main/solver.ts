import {fewestSwaps, mostLoops} from "./swaps";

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
    /** Whether `numSolutions` is only an estimate, so it can also be too high. */
    readonly isEstimate?: boolean;
    /** The fewest swaps to any of them, or if it ran out of time, the fewest that it found. */
    readonly fewestMoves: number;
    readonly isFewest: boolean;
    /** No solution takes fewer swaps than this, if it's known. */
    readonly leastMoves?: number;
}

function countLetters(letters: Iterable<string>): Map<string, number> {
    const counts = new Map<string, number>();
    for (const letter of letters) {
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

/** Says whether it's past `end`. Once it's true, it stays true. */
function timer(end: number): () => boolean {
    let numCalls = 0;
    let isOver = performance.now() >= end;
    return () => {
        if ((++numCalls & 0xfff) === 0) {
            isOver ||= performance.now() > end;
        }
        return isOver;
    };
}

/** Where the count of a letter is packed. */
interface Field {
    readonly lane: number;
    readonly shift: number;
    /** Covers the count, without its guard bit, before it's shifted. */
    readonly mask: number;
}

/**
 * Packs how many there are of each letter into a few integers, or lanes, to add and compare many letters at once.
 * Each letter has enough bits for all of it on the board, and then a guard bit, which is 0.
 */
class Packing {
    readonly numLanes: number;
    /** All of the board's letters. */
    readonly all: Int32Array;
    /** Only the guard bits. */
    readonly guards: Int32Array;
    /** Where each letter is, in the order that they're packed. */
    readonly fields: readonly Field[];
    private readonly fieldOf = new Map<string, Field>();
    /** The index of the letter that each bit is the guard of. */
    private readonly letterOfGuard: Uint8Array;

    constructor(board: readonly string[]) {
        const counts = countLetters(board.join(""));
        const all: number[] = [];
        const guards: number[] = [];
        const fields: Field[] = [];
        this.letterOfGuard = new Uint8Array(32 * counts.size);
        let shift = 32;
        // The rarest letters go first, since they run out first, and that's found from the first ones on.
        for (const [letter, count] of [...counts].sort(([, a], [, b]) => a - b)) {
            const numBits = 32 - Math.clz32(count) + 1;
            if (shift + numBits > 32) {
                all.push(0);
                guards.push(0);
                shift = 0;
            }
            const lane = all.length - 1;
            const field = {lane, shift, mask: (1 << (numBits - 1)) - 1};
            this.fieldOf.set(letter, field);
            this.letterOfGuard[lane * 32 + shift + numBits - 1] = fields.length;
            fields.push(field);
            all[lane]! |= count << shift;
            guards[lane]! |= 1 << (shift + numBits - 1);
            shift += numBits;
        }
        this.fields = fields;
        this.numLanes = all.length;
        this.all = Int32Array.from(all);
        this.guards = Int32Array.from(guards);
    }

    /** Pack a word into `lanes` at `offset`. */
    pack(word: string, lanes: Int32Array, offset: number) {
        for (const letter of word) {
            const field = this.fieldOf.get(letter);
            if (!field) {
                throw new RangeError(`${letter} isn't on the board`);
            }
            lanes[offset + field.lane]! += 1 << field.shift;
        }
    }

    /**
     * Set `to` to `from` without the letters of `word`.
     * Returns the index of the first letter that there aren't enough of, or -1 if it worked.
     */
    take(from: Int32Array, fromOffset: number, word: Int32Array, wordOffset: number, to: Int32Array): number {
        for (let lane = 0; lane < this.numLanes; lane++) {
            const guards = this.guards[lane]!;
            // A letter that runs out borrows its guard bit.
            const left = (from[fromOffset + lane]! | guards) - word[wordOffset + lane]!;
            const missing = ~left & guards;
            if (missing !== 0) {
                // The lowest one, since a letter that runs out can also make the ones after it look like they did.
                return this.letterOfGuard[lane * 32 + 31 - Math.clz32(missing & -missing)]!;
            }
            to[lane] = left ^ guards;
        }
        return -1;
    }
}

/** A hash table from packed letters to the ways of using exactly those letters for some rows. */
class Ways {
    size = 0;
    keys: Int32Array;
    /** How many ways. An empty slot has none. */
    counts: Float64Array;
    /** The fewest letters out of place in any of them. */
    minWrong: Uint8Array;
    private mask: number;

    constructor(private readonly numLanes: number) {
        this.mask = 63;
        this.keys = new Int32Array((this.mask + 1) * numLanes);
        this.counts = new Float64Array(this.mask + 1);
        this.minWrong = new Uint8Array(this.mask + 1);
    }

    /** The slot with these letters, or the empty one where they would go. */
    find(letters: Int32Array, offset = 0): number {
        const {numLanes, keys, counts, mask} = this;
        let hash = 0;
        for (let lane = 0; lane < numLanes; lane++) {
            hash = Math.imul(hash ^ letters[offset + lane]!, 0x9e3779b1);
            hash ^= hash >>> 15;
        }
        for (let slot = hash & mask; ; slot = (slot + 1) & mask) {
            if (counts[slot] === 0) {
                return slot;
            }
            let lane = 0;
            while (lane < numLanes && keys[slot * numLanes + lane] === letters[offset + lane]) {
                lane++;
            }
            if (lane === numLanes) {
                return slot;
            }
        }
    }

    add(letters: Int32Array, offset: number, count: number, minWrong: number) {
        const slot = this.find(letters, offset);
        if (this.counts[slot] === 0) {
            for (let lane = 0; lane < this.numLanes; lane++) {
                this.keys[slot * this.numLanes + lane] = letters[offset + lane]!;
            }
            this.minWrong[slot] = minWrong;
            this.size++;
        } else if (minWrong < this.minWrong[slot]!) {
            this.minWrong[slot] = minWrong;
        }
        this.counts[slot]! += count;
        if (this.size * 2 > this.mask) {
            this.grow();
        }
    }

    private grow() {
        const {keys, counts, minWrong, numLanes} = this;
        this.mask = this.mask * 4 + 3;
        this.size = 0;
        this.keys = new Int32Array((this.mask + 1) * numLanes);
        this.counts = new Float64Array(this.mask + 1);
        this.minWrong = new Uint8Array(this.mask + 1);
        for (const [slot, count] of counts.entries()) {
            if (count > 0) {
                this.add(keys, slot * numLanes, count, minWrong[slot]!);
            }
        }
    }
}

/** The words for one row, with anagrams together, since they leave the same letters for the other rows. */
interface Row {
    readonly numAnagrams: number;
    /** The packed letters of each set of anagrams, one after another. */
    readonly letters: Int32Array;
    /** How many words are in each set. */
    readonly counts: Float64Array;
    /** The fewest letters out of place in any word of each set. */
    readonly minWrong: Uint8Array;
    /**
     * They're sorted by how many they have of each letter, in order.
     * So when one doesn't fit because of a letter, neither do the ones after it with the same counts up to that letter.
     * For each set, and then for each letter, this is the next set after those.
     */
    readonly next: Uint32Array;
}

function countWrong(word: string, row: string): number {
    let numWrong = 0;
    for (let i = 0; i < row.length; i++) {
        if (word[i] !== row[i]) {
            numWrong++;
        }
    }
    return numWrong;
}

function groupAnagrams(packing: Packing, words: readonly string[], row: string): Row {
    const {numLanes} = packing;
    const ways = new Ways(numLanes);
    const packed = new Int32Array(numLanes);
    for (const word of words) {
        packed.fill(0);
        packing.pack(word, packed, 0);
        ways.add(packed, 0, 1, countWrong(word, row));
    }
    const {fields} = packing;
    const countOf = (slot: number, {lane, shift, mask}: Field) => (ways.keys[slot * numLanes + lane]! >>> shift) & mask;
    /** The index of the first letter that two sets have different counts of. */
    const firstDifference = (a: number, b: number) =>
        fields.findIndex(field => countOf(a, field) !== countOf(b, field));
    const slots = [...ways.counts.keys()]
        .filter(slot => ways.counts[slot]! > 0)
        .sort((a, b) => {
            const field = fields[firstDifference(a, b)];
            return field ? countOf(a, field) - countOf(b, field) : 0;
        });
    const next = new Uint32Array(slots.length * fields.length).fill(slots.length);
    for (let i = slots.length - 2; i >= 0; i--) {
        const difference = firstDifference(slots[i]!, slots[i + 1]!);
        for (let letter = 0; letter < fields.length; letter++) {
            next[i * fields.length + letter] = letter >= difference ? i + 1 : next[(i + 1) * fields.length + letter]!;
        }
    }
    const letters = new Int32Array(slots.length * numLanes);
    for (const [i, slot] of slots.entries()) {
        letters.set(ways.keys.subarray(slot * numLanes, (slot + 1) * numLanes), i * numLanes);
    }
    return {
        numAnagrams: slots.length,
        letters,
        counts: Float64Array.from(slots, slot => ways.counts[slot]!),
        minWrong: Uint8Array.from(slots, slot => ways.minWrong[slot]!),
        next,
    };
}

/**
 * The ways to fill the first rows together, for every choice of letters: no rows, then 1, then 2, and so on.
 * Many choices of words use the same letters, so there are far fewer entries than ways.
 * It stops once going through the words of all the other rows, and looking up the rest, is less work than another table.
 */
function fillFirstRows(packing: Packing, rows: readonly Row[], isOver: () => boolean): Ways[] {
    const {numLanes, all, fields} = packing;
    const none = new Ways(numLanes);
    none.add(new Int32Array(numLanes), 0, 1, 0);
    const tables = [none];
    const rest = new Int32Array(numLanes);
    const sum = new Int32Array(numLanes);
    for (const [i, row] of rows.entries()) {
        const last = tables.at(-1)!;
        const numLookups = rows.slice(i).reduce((product, row) => product * row.numAnagrams, 1);
        if (last.size * row.numAnagrams >= numLookups) {
            break;
        }
        const next = new Ways(numLanes);
        for (let slot = 0; slot < last.counts.length; slot++) {
            const count = last.counts[slot]!;
            if (count === 0) {
                continue;
            }
            packing.take(all, 0, last.keys, slot * numLanes, rest);
            for (let i = 0; i < row.numAnagrams;) {
                if (isOver()) {
                    // It would be missing some ways, and then nothing could be ruled out by it.
                    return tables;
                }
                const missing = packing.take(rest, 0, row.letters, i * numLanes, sum);
                if (missing >= 0) {
                    i = row.next[i * fields.length + missing]!;
                    continue;
                }
                for (let lane = 0; lane < numLanes; lane++) {
                    sum[lane] = all[lane]! - sum[lane]!;
                }
                next.add(sum, 0, count * row.counts[i]!, last.minWrong[slot]! + row.minWrong[i]!);
                i++;
            }
        }
        tables.push(next);
    }
    return tables;
}

/** Go through the words of the last rows, and look up how many ways there are to fill the rest. */
function countSolutions(
    packing: Packing,
    rows: readonly Row[],
    tables: readonly Ways[],
    isOver: () => boolean,
): Pick<Answer, "numSolutions" | "countedAll"> {
    const table = tables.at(-1)!;
    const lefts = rows.map(() => new Int32Array(packing.numLanes));
    let numSolutions = 0;
    let countedAll = true;

    function count(numRows: number, left: Int32Array, numWays: number) {
        if (numRows === tables.length - 1) {
            numSolutions += numWays * table.counts[table.find(left)]!;
            return;
        }
        const row = rows[numRows - 1]!;
        const next = lefts[numRows - 1]!;
        for (let i = 0; i < row.numAnagrams;) {
            if (isOver()) {
                countedAll = false;
                return;
            }
            const missing = packing.take(left, 0, row.letters, i * packing.numLanes, next);
            if (missing >= 0) {
                i = row.next[i * packing.fields.length + missing]!;
                continue;
            }
            count(numRows - 1, next, numWays * row.counts[i]!);
            i++;
        }
    }
    count(rows.length, packing.all, 1);
    // At least the hidden words are one.
    return {numSolutions: Math.max(numSolutions, 1), countedAll};
}

/** Go through the solutions, from the last row, leaving out whatever can't beat the best one so far. */
function findFewestMoves(
    {board, solution, words}: Puzzle,
    packing: Packing,
    rows: readonly Row[],
    tables: readonly Ways[],
    isOver: () => boolean,
): Pick<Answer, "fewestMoves" | "isFewest"> {
    const {numLanes} = packing;
    let fewestMoves = fewestSwaps(board, solution);
    let isFewest = true;

    const letterIndices = new Map([...new Set(board.join(""))].map((letter, i) => [letter, i]));
    const numLetters = letterIndices.size;
    const indicesOf = (word: string) => Uint8Array.from(word.split(""), letter => letterIndices.get(letter)!);

    // The words of each row, the ones with the fewest letters out of place first.
    const candidates = board.map((row, i) => {
        const sorted = (words[i] ?? [])
            .map(word => ({word, numWrong: countWrong(word, row)}))
            .sort((a, b) => a.numWrong - b.numWrong);
        const packed = new Int32Array(sorted.length * numLanes);
        for (const [j, {word}] of sorted.entries()) {
            packing.pack(word, packed, j * numLanes);
        }
        return {
            packed,
            numWrong: Uint8Array.from(sorted, ({numWrong}) => numWrong),
            indices: sorted.map(({word}) => indicesOf(word)),
        };
    });
    const boardIndices = board.map(indicesOf);

    // The fewest letters out of place in the first rows, whatever letters they use.
    const minWrongOf = [0];
    for (const [i, row] of rows.entries()) {
        minWrongOf.push(minWrongOf[i]! + row.minWrong.reduce((a, b) => Math.min(a, b), Infinity));
    }

    // See `fewestSwaps`: an edge for each letter out of place, from the letter there to the one that should be.
    const edges = new Int32Array(numLetters * numLetters);
    const lefts = board.map(() => new Int32Array(numLanes));

    /**
     * The fewest swaps that a solution could take, given the letters out of place in the rows chosen so far,
     * the pairs of opposite edges among them, and the fewest letters out of place in the other rows.
     */
    function leastSwaps(numWrong: number, numPairs: number, minWrongLeft: number): number {
        // A pair is always worth a loop. Any other loop has either at least 3 of the edges so far, or some of the rest.
        const numUnpaired = numWrong - 2 * numPairs;
        const maxLoops =
            numUnpaired <= minWrongLeft
                ? Math.floor((numUnpaired + minWrongLeft) / 2)
                : minWrongLeft + Math.floor((numUnpaired - minWrongLeft) / 3);
        return numWrong + minWrongLeft - numPairs - maxLoops;
    }

    function search(numRows: number, left: Int32Array, numWrong: number, numPairs: number) {
        if (numRows === 0) {
            // Take a copy, since this uses up the edges.
            fewestMoves = Math.min(fewestMoves, numWrong - mostLoops(edges.slice(), numLetters, numWrong));
            return;
        }
        const row = numRows - 1;
        const {packed, numWrong: wrongs, indices} = candidates[row]!;
        const from = boardIndices[row]!;
        const next = lefts[row]!;
        const table = tables[row];
        for (let i = 0; i < indices.length; i++) {
            if (isOver()) {
                isFewest = false;
                return;
            }
            const nextWrong = numWrong + wrongs[i]!;
            // Even if every new edge made a pair. The rest of the words have as many letters out of place, or more.
            if (Math.ceil((nextWrong + minWrongOf[row]!) / 2) >= fewestMoves) {
                break;
            }
            if (packing.take(left, 0, packed, i * numLanes, next) >= 0) {
                continue;
            }
            let minWrongLeft = minWrongOf[row]!;
            if (table) {
                const slot = table.find(next);
                if (table.counts[slot] === 0) {
                    // No words use exactly the rest of the letters.
                    continue;
                }
                minWrongLeft = table.minWrong[slot]!;
            }
            const to = indices[i]!;
            let nextPairs = numPairs;
            for (let j = 0; j < to.length; j++) {
                const x = from[j]!;
                const y = to[j]!;
                if (x !== y) {
                    const edge = x * numLetters + y;
                    if (edges[edge]! < edges[y * numLetters + x]!) {
                        nextPairs++;
                    }
                    edges[edge]!++;
                }
            }
            if (leastSwaps(nextWrong, nextPairs, minWrongLeft) < fewestMoves) {
                search(row, next, nextWrong, nextPairs);
            }
            for (let j = 0; j < to.length; j++) {
                if (from[j] !== to[j]) {
                    edges[from[j]! * numLetters + to[j]!]!--;
                }
            }
        }
    }
    search(board.length, packing.all, 0, 0);
    return {fewestMoves, isFewest};
}

/** What it takes to go through the solutions of a board. */
export interface Prepared {
    readonly packing: Packing;
    readonly rows: readonly Row[];
    /** From `fillFirstRows`. */
    readonly tables: readonly Ways[];
}

/** Prepare to solve a board, for up to about `maxTime` milliseconds. */
export function prepare({board, words}: Puzzle, maxTime: number): Prepared {
    const isOver = timer(performance.now() + maxTime);
    const packing = new Packing(board);
    const rows = board.map((row, i) => groupAnagrams(packing, words[i] ?? [], row));
    return {packing, rows, tables: fillFirstRows(packing, rows, isOver)};
}

/**
 * Count the ways to solve a board and find the fewest moves, for up to about `maxTime` milliseconds.
 * If it's already prepared, that's left out of the time.
 */
export function solve(puzzle: Puzzle, maxTime: number, prepared = prepare(puzzle, maxTime * 0.4)): Answer {
    const {packing, rows, tables} = prepared;
    // Finding the fewest moves can also use the time that counting didn't.
    const start = performance.now();
    return {
        ...countSolutions(packing, rows, tables, timer(start + maxTime * 0.3)),
        ...findFewestMoves(puzzle, packing, rows, tables, timer(start + maxTime * 0.6)),
    };
}
