import type {Puzzle} from "./solver";
import {fewestSwaps, mostLoops} from "./swaps";

// These all worked best on boards of sizes 9 to 22, out of the few values that were tried.
/** The share of a loop to count for a letter out of place that isn't in a pair. A pair is a loop, so it's 1/2 there. */
const loopShare = 0.3;
/** The price, in swaps, of each letter that there are too many or too few of. */
const offPrice = 0.4;
/** How much worse, in swaps, a change can easily be, at the start and at the end. */
const firstTemperature = 0.3;
const lastTemperature = 0.15;
/** How many times to change one row before refilling some exactly. */
const changesPerRefill = 8;
/** Longer rows have too few other words with the same letters. */
const longestRefill = 10;

/** One row, and the words that it can be, laid out to go through all of them fast. */
interface Row {
    /** The row on the board, as indices of letters. */
    readonly from: Uint8Array;
    readonly numWords: number;
    /** The letters of every word, one word after another. */
    readonly to: Uint8Array;
    /** For the same letters, where the price of each one is, by its place in the word. */
    readonly placeIndices: Uint16Array;
    /** For the same letters, where the price of each one is, by how many of it came before in the word. */
    readonly countIndices: Uint16Array;
    /** How many there are of each letter, for one word after another. */
    readonly counts: Uint8Array;
    /** Anagrams have the same hash, and taking letters away subtracts their hashes. */
    readonly hashes: Int32Array;
    readonly byHash: ReadonlyMap<number, readonly number[]>;
}

/** Picks one of the choices it's given, each with a chance in proportion to its weight. */
class Picker {
    private sum = 0;

    /** Whether to take this one instead of the one before. */
    pick(weight: number): boolean {
        this.sum += weight;
        return Math.random() * this.sum < weight;
    }
}

/**
 * Look for a solution with fewer moves than the hidden words, for `maxTime` milliseconds, and return how many it takes.
 *
 * It's simulated annealing: it changes one row at a time to a random word, more likely one that takes fewer moves.
 * That can leave too many of some letters and too few of others, for a price,
 * so now and then it also refills 2 or 3 of the shorter rows with exactly the letters that are left.
 * It finds good solutions on boards that are far too big to go through all of them, but can't tell if one is the best.
 */
export function improveMoves({board, solution, words}: Puzzle, maxTime: number): number {
    const start = performance.now();
    let fewestMoves = fewestSwaps(board, solution);
    const current = solution.map((word, i) => words[i]?.indexOf(word) ?? -1);
    if (current.includes(-1)) {
        // The lexicon has changed since the game started.
        return fewestMoves;
    }

    const letters = [...new Set(board.join(""))];
    const numLetters = letters.length;
    const letterIndices = new Map(letters.map((letter, i) => [letter, i]));
    const indicesOf = (word: string) => Uint8Array.from(word.split(""), letter => letterIndices.get(letter)!);
    const letterHashes = Int32Array.from(letters, () => Math.floor(Math.random() * 2 ** 32) | 0);
    /** More than there can be of a letter in a word. */
    const maxCount = board.length + 1;

    const rows = board.map((boardRow, i): Row => {
        const {length} = boardRow;
        const rowWords = words[i] ?? [];
        const to = new Uint8Array(rowWords.length * length);
        const placeIndices = new Uint16Array(to.length);
        const countIndices = new Uint16Array(to.length);
        const counts = new Uint8Array(rowWords.length * numLetters);
        const hashes = new Int32Array(rowWords.length);
        const byHash = new Map<number, number[]>();
        for (const [word, text] of rowWords.entries()) {
            let hash = 0;
            for (const [place, letter] of indicesOf(text).entries()) {
                const at = word * length + place;
                to[at] = letter;
                placeIndices[at] = place * numLetters + letter;
                countIndices[at] = letter * maxCount + counts[word * numLetters + letter]!++;
                hash = (hash + letterHashes[letter]!) | 0;
            }
            hashes[word] = hash;
            const anagrams = byHash.get(hash);
            if (anagrams) {
                anagrams.push(word);
            } else {
                byHash.set(hash, [word]);
            }
        }
        return {
            from: indicesOf(boardRow),
            numWords: rowWords.length,
            to,
            placeIndices,
            countIndices,
            counts,
            hashes,
            byHash,
        };
    });

    // See `fewestSwaps`: an edge for each letter out of place, from the letter there to the one that should be.
    const edges = new Int32Array(numLetters * numLetters);
    let numWrong = 0;
    /** How many pairs of opposite edges there are. */
    let numPairs = 0;
    /** How many more of each letter it takes to use exactly the board's letters, or fewer if it's negative. */
    const needed = new Int32Array(numLetters);
    for (const letter of indicesOf(board.join(""))) {
        needed[letter]!++;
    }

    function add({from, to}: Row, word: number) {
        for (let place = 0; place < from.length; place++) {
            const x = from[place]!;
            const y = to[word * from.length + place]!;
            needed[y]!--;
            if (x !== y) {
                numWrong++;
                if (edges[x * numLetters + y]!++ < edges[y * numLetters + x]!) {
                    numPairs++;
                }
            }
        }
    }

    function remove({from, to}: Row, word: number) {
        for (let place = 0; place < from.length; place++) {
            const x = from[place]!;
            const y = to[word * from.length + place]!;
            needed[y]!++;
            if (x !== y) {
                numWrong--;
                if (--edges[x * numLetters + y]! < edges[y * numLetters + x]!) {
                    numPairs--;
                }
            }
        }
    }

    /** About how many swaps it takes, since counting the loops is slow. */
    const estimate = () => numWrong - numPairs - loopShare * (numWrong - 2 * numPairs);
    let bestEstimate = Infinity;

    /** Count the swaps, if there can be fewer than before. The letters have to be exactly the board's. */
    function checkMoves() {
        const estimated = estimate();
        // The estimate can be a bit off either way.
        if (estimated <= bestEstimate + 1 - loopShare) {
            bestEstimate = Math.min(bestEstimate, estimated);
            // Take a copy, since this uses up the edges.
            fewestMoves = Math.min(fewestMoves, numWrong - mostLoops(edges.slice(), numLetters, numWrong));
        }
    }

    const placePrices = new Float64Array(maxCount * numLetters);
    const countPrices = new Float64Array(numLetters * maxCount);
    const prices = new Float64Array(rows.reduce((most, row) => Math.max(most, row.numWords), 0));

    /** Change a row to any of its words. */
    function changeRow(rowIndex: number, temperature: number) {
        const row = rows[rowIndex]!;
        const {from, numWords, placeIndices, countIndices} = row;
        remove(row, current[rowIndex]!);
        for (const [place, x] of from.entries()) {
            for (let y = 0; y < numLetters; y++) {
                const makesPair = edges[y * numLetters + x]! > edges[x * numLetters + y]!;
                placePrices[place * numLetters + y] = x === y ? 0 : makesPair ? loopShare : 1 - loopShare;
            }
        }
        for (let letter = 0; letter < numLetters; letter++) {
            for (let count = 0; count < maxCount; count++) {
                countPrices[letter * maxCount + count] = count < needed[letter]! ? -offPrice : offPrice;
            }
        }
        let minPrice = Infinity;
        for (let word = 0, at = 0; word < numWords; word++) {
            let price = 0;
            for (const end = at + from.length; at < end; at++) {
                price += placePrices[placeIndices[at]!]! + countPrices[countIndices[at]!]!;
            }
            prices[word] = price;
            minPrice = Math.min(minPrice, price);
        }
        const picker = new Picker();
        for (let word = 0; word < numWords; word++) {
            const extra = (prices[word]! - minPrice) / temperature;
            // The others are too unlikely to be worth the time.
            if (extra < 12 && picker.pick(Math.exp(-extra))) {
                current[rowIndex] = word;
            }
        }
        add(row, current[rowIndex]!);
        if (needed.every(count => count === 0)) {
            checkMoves();
        }
    }

    function fits({counts}: Row, word: number): boolean {
        for (let letter = 0; letter < numLetters; letter++) {
            if (counts[word * numLetters + letter]! > needed[letter]!) {
                return false;
            }
        }
        return true;
    }

    /** Change some rows to words that use exactly the letters that the others leave, if there are any. */
    function refill(rowIndices: readonly number[], temperature: number) {
        for (const i of rowIndices) {
            remove(rows[i]!, current[i]!);
        }
        if (needed.every(count => count >= 0)) {
            const found = findRefill(rowIndices, temperature);
            for (const [i, word] of found) {
                current[i] = word;
            }
            for (const i of rowIndices) {
                add(rows[i]!, current[i]!);
            }
            if (found.size > 0) {
                checkMoves();
            }
        } else {
            for (const i of rowIndices) {
                add(rows[i]!, current[i]!);
            }
        }
    }

    /** The word for each row, or nothing if no words fit. */
    function findRefill(rowIndices: readonly number[], temperature: number): ReadonlyMap<number, number> {
        const choices = rowIndices
            .map(rowIndex => {
                const row = rows[rowIndex]!;
                const fitting: number[] = [];
                for (let word = 0; word < row.numWords; word++) {
                    if (fits(row, word)) {
                        fitting.push(word);
                    }
                }
                return {rowIndex, row, fitting};
            })
            // The last row is looked up by its letters, so it's the one with the most words.
            .sort((a, b) => a.fitting.length - b.fitting.length);
        const lastRow = choices.at(-1)!.row;
        const before = estimate();
        const picker = new Picker();
        const chosen: number[] = [];
        let picked: readonly number[] = [];

        function search(depth: number, hash: number) {
            const {row, fitting} = choices[depth]!;
            const isLast = depth === choices.length - 1;
            for (const word of isLast ? (row.byHash.get(hash) ?? []) : fitting) {
                const nextHash = (hash - row.hashes[word]!) | 0;
                if (depth === choices.length - 2 && !lastRow.byHash.has(nextHash)) {
                    continue;
                }
                // Other letters can have the same hash, so this also checks the last row.
                if (!fits(row, word)) {
                    continue;
                }
                add(row, word);
                chosen.push(word);
                if (!isLast) {
                    search(depth + 1, nextHash);
                } else if (picker.pick(Math.exp((before - estimate()) / temperature))) {
                    picked = chosen.slice();
                }
                chosen.pop();
                remove(row, word);
            }
        }
        search(
            0,
            needed.reduce((hash, count, letter) => (hash + Math.imul(count, letterHashes[letter]!)) | 0, 0),
        );
        return new Map(picked.map((word, i) => [choices[i]!.rowIndex, word]));
    }

    for (const [i, row] of rows.entries()) {
        add(row, current[i]!);
    }
    for (let numChanges = 1; ; numChanges++) {
        const elapsed = (performance.now() - start) / maxTime;
        if (!(elapsed < 1)) {
            return fewestMoves;
        }
        const temperature = firstTemperature * (lastTemperature / firstTemperature) ** elapsed;
        changeRow(Math.floor(Math.random() * rows.length), temperature);
        if (numChanges % changesPerRefill === 0) {
            const picked = new Set<number>();
            const numPicked = Math.min(rows.length, Math.random() < 0.3 ? 2 : 3);
            while (picked.size < numPicked) {
                // Mostly the shortest rows, which have the most words for their letters.
                picked.add(Math.floor(Math.random() ** 1.7 * Math.min(rows.length, longestRefill)));
            }
            refill([...picked], temperature);
        }
    }
}
