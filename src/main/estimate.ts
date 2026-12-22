import type {Prepared} from "./solver";

export interface Estimate {
    readonly numSolutions: number;
    /** About how far off it could be, as a share of it. Infinity if there's no telling. */
    readonly error: number;
}

/** How many partial solutions to extend together. */
const batchSize = 40;

/** Invert a symmetric matrix that's positive definite, in place. */
function invert(matrix: Float64Array, size: number) {
    for (let pivot = 0; pivot < size; pivot++) {
        const scale = 1 / matrix[pivot * size + pivot]!;
        matrix[pivot * size + pivot] = 1;
        for (let x = 0; x < size; x++) {
            matrix[pivot * size + x]! *= scale;
        }
        for (let y = 0; y < size; y++) {
            const factor = matrix[y * size + pivot]!;
            if (y === pivot || factor === 0) {
                continue;
            }
            matrix[y * size + pivot] = 0;
            for (let x = 0; x < size; x++) {
                matrix[y * size + x]! -= factor * matrix[pivot * size + x]!;
            }
        }
    }
}

/**
 * Estimate how many ways there are to solve a board, for about `maxTime` milliseconds.
 *
 * It fills the rows with random words, from the last row on, and looks up how many ways there are to fill the first ones.
 * Each choice is divided by its chance, so the average over many tries is right, whatever the chances are.
 * But to get close to it fast, the chances should be near to how many solutions have each word.
 * So they go by a guess of how many ways are left to use the rest of the letters:
 * if each row took a random word, the letters that they use together would be close to a normal distribution.
 */
export function estimateSolutions({packing, rows, tables}: Prepared, maxTime: number): Estimate {
    const start = performance.now();
    const {fields, numLanes, all} = packing;
    const numLetters = fields.length;
    const numFirst = tables.length - 1;
    const firstWays = tables[numFirst]!;
    const available = Float64Array.from(fields, ({lane, shift, mask}) => (all[lane]! >>> shift) & mask);
    const words = rows.map((row, length) => {
        // Every letter of each set of anagrams.
        const letters = new Uint8Array(row.numAnagrams * (length + 1));
        let at = 0;
        for (let i = 0; i < row.numAnagrams; i++) {
            for (const [letter, {lane, shift, mask}] of fields.entries()) {
                const count = (row.letters[i * numLanes + lane]! >>> shift) & mask;
                letters.fill(letter, at, at + count);
                at += count;
            }
        }
        return {length: length + 1, letters, weights: new Float64Array(row.numAnagrams)};
    });

    // Weigh the letters so that, on average, random words use exactly the board's letters.
    const tilt = new Float64Array(numLetters);
    const means = rows.map(() => new Float64Array(numLetters));
    function weigh() {
        for (const [i, {length, letters, weights}] of words.entries()) {
            const {counts} = rows[i]!;
            const mean = means[i]!.fill(0);
            let max = -Infinity;
            for (let word = 0, at = 0; word < weights.length; word++) {
                let weight = Math.log(counts[word]!);
                for (const end = at + length; at < end; at++) {
                    weight += tilt[letters[at]!]!;
                }
                weights[word] = weight;
                max = Math.max(max, weight);
            }
            let sum = 0;
            for (let word = 0; word < weights.length; word++) {
                sum += weights[word] = Math.exp(weights[word]! - max);
            }
            for (let word = 0, at = 0; word < weights.length; word++) {
                const weight = (weights[word]! /= sum);
                for (const end = at + length; at < end; at++) {
                    mean[letters[at]!]! += weight;
                }
            }
        }
    }
    for (let i = 0; i < 40; i++) {
        weigh();
        for (let letter = 0; letter < numLetters; letter++) {
            const mean = means.reduce((sum, mean) => sum + mean[letter]!, 0);
            tilt[letter]! += (0.7 * (available[letter]! - mean)) / (available[letter]! + 0.1);
        }
    }
    weigh();

    // For the rows before each one, the mean of the letters that they use, and the inverse of the covariance.
    const meansBefore: Float64Array[] = [];
    const inverses: Float64Array[] = [];
    const meanBefore = new Float64Array(numLetters);
    const covariance = new Float64Array(numLetters * numLetters);
    for (const [i, {length, letters, weights}] of words.entries()) {
        meansBefore.push(meanBefore.slice());
        const inverse = covariance.slice();
        for (let letter = 0; letter < numLetters; letter++) {
            // The counts are whole, and add up to a fixed number, so it can't be inverted without some extra.
            inverse[letter * numLetters + letter]! += 0.1;
        }
        invert(inverse, numLetters);
        inverses.push(inverse);
        for (let word = 0; word < weights.length; word++) {
            const weight = weights[word]!;
            if (weight < 1e-9) {
                continue;
            }
            for (let a = word * length; a < (word + 1) * length; a++) {
                for (let b = word * length; b < (word + 1) * length; b++) {
                    covariance[letters[a]! * numLetters + letters[b]!]! += weight;
                }
            }
        }
        const mean = means[i]!;
        for (let x = 0; x < numLetters; x++) {
            meanBefore[x]! += mean[x]!;
            for (let y = 0; y < numLetters; y++) {
                covariance[x * numLetters + y]! -= mean[x]! * mean[y]!;
            }
        }
    }
    // The part of the guess for each word that doesn't depend on the letters that are left.
    const wordGuesses = words.map(({length, letters, weights}, i) => {
        const inverse = inverses[i]!;
        const {counts} = rows[i]!;
        return weights.map((_, word) => {
            let square = 0;
            for (let a = word * length; a < (word + 1) * length; a++) {
                for (let b = word * length; b < (word + 1) * length; b++) {
                    square += inverse[letters[a]! * numLetters + letters[b]!]!;
                }
            }
            return Math.log(counts[word]!) - square / 2;
        });
    });

    /** The partial solutions: the letters that each has left, and how many it stands for. */
    let lefts = new Int32Array(batchSize * numLanes);
    let nextLefts = new Int32Array(batchSize * numLanes);
    const numWays = new Float64Array(batchSize);
    /** The logarithm of the guess of how many ways there are to use the letters left, up to a constant. */
    const guesses = new Float64Array(batchSize);
    const next = new Int32Array(numLanes);
    const difference = new Float64Array(numLetters);
    const slopes = new Float64Array(numLetters);
    const scores = words.map(({weights}) => new Float64Array(weights.length));

    /** Give one of the partial solutions another word. */
    function extend(rowIndex: number, partial: number) {
        const row = rows[rowIndex]!;
        const {length, letters} = words[rowIndex]!;
        const mean = meansBefore[rowIndex]!;
        const inverse = inverses[rowIndex]!;
        const guess = wordGuesses[rowIndex]!;
        const score = scores[rowIndex]!;
        const offset = partial * numLanes;
        for (const [letter, {lane, shift, mask}] of fields.entries()) {
            difference[letter] = ((lefts[offset + lane]! >>> shift) & mask) - mean[letter]!;
        }
        let base = 0;
        for (let x = 0; x < numLetters; x++) {
            let slope = 0;
            for (let y = 0; y < numLetters; y++) {
                slope += inverse[x * numLetters + y]! * difference[y]!;
            }
            base -= (slope * difference[x]!) / 2 + tilt[x]! * difference[x]!;
            slopes[x] = slope + tilt[x]!;
        }
        let max = -Infinity;
        for (let word = 0, at = 0; word < row.numAnagrams; word++) {
            let sum = guess[word]!;
            for (const end = at + length; at < end; at++) {
                sum += slopes[letters[at]!]!;
            }
            score[word] = sum;
            if (sum > max && packing.take(lefts, offset, row.letters, word * numLanes, next) < 0) {
                max = sum;
            }
        }
        let sum = 0;
        let picked = -1;
        let pickedWeight = 0;
        for (let word = 0; word < row.numAnagrams; word++) {
            // Leaving out the rest makes it too low, but by far less than the error.
            if (score[word]! < max - 14) {
                continue;
            }
            if (packing.take(lefts, offset, row.letters, word * numLanes, next) >= 0) {
                continue;
            }
            const weight = Math.exp(score[word]! - max);
            sum += weight;
            if (Math.random() * sum < weight) {
                picked = word;
                pickedWeight = weight;
            }
        }
        if (picked < 0) {
            numWays[partial] = 0;
            return;
        }
        packing.take(lefts, offset, row.letters, picked * numLanes, next);
        lefts.set(next, offset);
        numWays[partial]! *= (row.counts[picked]! * sum) / pickedWeight;
        guesses[partial] = base + score[picked]! - Math.log(row.counts[picked]!);
    }

    /** Copy the partial solutions that probably stand for the most, and drop the ones for the least. */
    function resample() {
        let max = -Infinity;
        for (let i = 0; i < batchSize; i++) {
            if (numWays[i]! > 0) {
                max = Math.max(max, Math.log(numWays[i]!) + guesses[i]!);
            }
        }
        if (max === -Infinity) {
            return;
        }
        const shares = Float64Array.from(numWays, (ways, i) =>
            ways > 0 ? Math.exp(Math.log(ways) + guesses[i]! - max) : 0,
        );
        const sum = shares.reduce((a, b) => a + b, 0);
        const squares = shares.reduce((a, b) => a + b * b, 0);
        if ((sum * sum) / squares > batchSize / 2) {
            // They're even enough.
            return;
        }
        const ways = numWays.slice();
        let copied = 0;
        let end = 0;
        const shift = Math.random();
        for (const [i, share] of shares.entries()) {
            const numCopies = (share / sum) * batchSize;
            end += numCopies;
            while (copied < batchSize && copied + shift < end) {
                nextLefts.set(lefts.subarray(i * numLanes, (i + 1) * numLanes), copied * numLanes);
                numWays[copied] = ways[i]! / numCopies;
                copied++;
            }
        }
        numWays.fill(0, copied);
        [lefts, nextLefts] = [nextLefts, lefts];
    }

    const estimates: number[] = [];
    do {
        for (let i = 0; i < batchSize; i++) {
            lefts.set(all, i * numLanes);
        }
        numWays.fill(1);
        for (let rowIndex = rows.length - 1; rowIndex >= numFirst; rowIndex--) {
            for (let i = 0; i < batchSize; i++) {
                if (numWays[i]! > 0) {
                    extend(rowIndex, i);
                }
            }
            if (rowIndex > numFirst) {
                resample();
            }
        }
        let sum = 0;
        for (let i = 0; i < batchSize; i++) {
            if (numWays[i]! > 0) {
                sum += numWays[i]! * firstWays.counts[firstWays.find(lefts, i * numLanes)]!;
            }
        }
        estimates.push(sum / batchSize);
    } while (performance.now() - start < maxTime);

    const mean = estimates.reduce((a, b) => a + b, 0) / estimates.length;
    const variance = estimates.reduce((sum, e) => sum + (e - mean) ** 2, 0) / (estimates.length - 1);
    const error = Math.sqrt(variance / estimates.length) / mean;
    return {numSolutions: mean, error: Number.isNaN(error) ? Infinity : error};
}
