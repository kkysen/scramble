import type {Puzzle} from "./solver";

/** Going through one of the letters. The sets of letters are what's left of the words, without the letters before it. */
interface Level {
    /** One more than how many of the letter there are on the board. */
    readonly modulus: number;
    /** For each set, how many of the letter it has, and which set it is without them. */
    readonly counts: Uint8Array;
    readonly nexts: Int32Array;
    /** How many sets there are at the next level. */
    readonly numNext: number;
    /** From here on, each set at the next level is the only one of a row, and has no letters left. */
    readonly firstFinished: number;
}

/**
 * Count exactly how many ways there are to solve a board, or nothing if it would take more than about `maxSteps` steps.
 *
 * Think of each word as a product of its letters, and of each row as the sum of its words.
 * Then the number of solutions is how often the product of the board's letters is in the product of all the rows.
 * That's the average of the product of the rows, over the product of the board's letters,
 * with every choice of roots of unity for the letters.
 * With one more root than there are of a letter, any other number of it averages to 0.
 * One letter can be left out, since the rows always have the same number of letters.
 */
export function countExactly({board, words}: Puzzle, maxSteps: number): number | undefined {
    const available = new Map<string, number>();
    for (const letter of board.join("")) {
        available.set(letter, (available.get(letter) ?? 0) + 1);
    }
    // The most common letters go first, so that most of the words are the same by the time there are the most roots.
    const letters = [...available].sort(([, a], [, b]) => b - a).slice(0, -1);
    const letterIndices = new Map(letters.map(([letter], i) => [letter, i]));

    // Each set is a string of the counts of the letters, with how many words have it.
    const rows = words.map(rowWords => {
        const sets = new Map<string, number>();
        for (const word of rowWords) {
            const counts = new Uint8Array(letters.length);
            for (const letter of word) {
                const index = letterIndices.get(letter);
                if (index !== undefined) {
                    counts[index]!++;
                }
            }
            const set = String.fromCharCode(...counts);
            sets.set(set, (sets.get(set) ?? 0) + 1);
        }
        return sets;
    });
    const firstSums = Float64Array.from(rows.flatMap(sets => [...sets.values()]));
    let sets = rows.map(row => [...row.keys()]);
    if (letters.length === 0) {
        return firstSums.reduce((product, sum) => product * sum, 1);
    }

    const levels: Level[] = [];
    let numPoints = 1;
    let numSteps = 0;
    for (const [, count] of letters) {
        const modulus = count + 1;
        const numSets = sets.reduce((sum, row) => sum + row.length, 0);
        numPoints *= modulus;
        // Half of the points are the conjugates of the others.
        numSteps += (numPoints * numSets) / 2;
        if (numSteps > maxSteps) {
            return undefined;
        }
        const nextIndices = sets.map(row => {
            const indices = new Map<string, number>();
            for (const set of row) {
                const next = set.slice(1);
                if (!indices.has(next)) {
                    indices.set(next, indices.size);
                }
            }
            return indices;
        });
        const isFinished = nextIndices.map(row => row.size === 1 && /^\0*$/.test([...row.keys()][0]!));
        // The finished rows go last, since the next level doesn't need them.
        const offsets = nextIndices.map(() => 0);
        let numNext = 0;
        for (const [i, row] of nextIndices.entries()) {
            if (!isFinished[i]) {
                offsets[i] = numNext;
                numNext += row.size;
            }
        }
        const firstFinished = numNext;
        for (const i of nextIndices.keys()) {
            if (isFinished[i]) {
                offsets[i] = numNext++;
            }
        }
        levels.push({
            modulus,
            counts: Uint8Array.from(sets.flatMap(row => row.map(set => set.charCodeAt(0)))),
            nexts: Int32Array.from(
                sets.flatMap((row, i) => row.map(set => offsets[i]! + nextIndices[i]!.get(set.slice(1))!)),
            ),
            numNext,
            firstFinished,
        });
        sets = nextIndices.filter((_, i) => !isFinished[i]).map(row => [...row.keys()]);
    }

    // The sum for each set, as complex numbers.
    const reals = [firstSums, ...levels.map(({numNext}) => new Float64Array(numNext))];
    const imaginaries = reals.map(sums => new Float64Array(sums.length));
    // The powers of each root, one root after another.
    const roots = levels.map(({modulus}) => {
        const angles = Array.from(
            {length: modulus * modulus},
            (_, i) => (2 * Math.PI * ((Math.floor(i / modulus) * (i % modulus)) % modulus)) / modulus,
        );
        return {cos: Float64Array.from(angles, Math.cos), sin: Float64Array.from(angles, Math.sin)};
    });

    /**
     * The sum of the real parts for every root of the rest of the letters, times the product so far.
     * Adding up each level by itself first keeps the rounding errors small.
     */
    function sumRoots(depth: number, real: number, imaginary: number, isReal: boolean): number {
        const level = levels[depth];
        if (!level) {
            return real;
        }
        const {modulus, counts, nexts, numNext, firstFinished} = level;
        const {cos, sin} = roots[depth]!;
        const fromReal = reals[depth]!;
        const fromImaginary = imaginaries[depth]!;
        const toReal = reals[depth + 1]!;
        const toImaginary = imaginaries[depth + 1]!;
        let total = 0;
        // If all the roots so far are real, then the conjugate of this one gives the conjugate of the product.
        const lastRoot = isReal ? Math.floor(modulus / 2) : modulus - 1;
        for (let root = 0; root <= lastRoot; root++) {
            const isRootReal = root === 0 || 2 * root === modulus;
            // Usually there are so few that `fill` is slower.
            for (let i = 0; i < numNext; i++) {
                toReal[i] = 0;
                toImaginary[i] = 0;
            }
            const offset = root * modulus;
            // This is nearly all of the work, so it only reads everything once, and doesn't multiply by 1 or -1.
            if (isRootReal) {
                for (let i = 0; i < nexts.length; i++) {
                    const next = nexts[i]!;
                    if (root !== 0 && (counts[i]! & 1) === 1) {
                        toReal[next]! -= fromReal[i]!;
                        toImaginary[next]! -= fromImaginary[i]!;
                    } else {
                        toReal[next]! += fromReal[i]!;
                        toImaginary[next]! += fromImaginary[i]!;
                    }
                }
            } else {
                for (let i = 0; i < nexts.length; i++) {
                    const next = nexts[i]!;
                    const power = offset + counts[i]!;
                    const c = cos[power]!;
                    const s = sin[power]!;
                    const r = fromReal[i]!;
                    const q = fromImaginary[i]!;
                    toReal[next]! += r * c - q * s;
                    toImaginary[next]! += r * s + q * c;
                }
            }
            // Dividing by the root as often as the letter is there is the same as multiplying by it once.
            const weight = isReal && !isRootReal ? 2 : 1;
            let productReal = weight * (real * cos[offset + 1]! - imaginary * sin[offset + 1]!);
            let productImaginary = weight * (real * sin[offset + 1]! + imaginary * cos[offset + 1]!);
            for (let i = firstFinished; i < numNext; i++) {
                const nextReal = productReal * toReal[i]! - productImaginary * toImaginary[i]!;
                productImaginary = productReal * toImaginary[i]! + productImaginary * toReal[i]!;
                productReal = nextReal;
            }
            if (productReal !== 0 || productImaginary !== 0) {
                total += sumRoots(depth + 1, productReal, productImaginary, isReal && isRootReal);
            }
        }
        return total;
    }
    const count = sumRoots(0, 1, 0, true) / numPoints;
    const rounded = Math.round(count);
    // It's a whole number, so if it isn't close to one, there were too many rounding errors to be sure of it.
    return Math.abs(count - rounded) < 0.2 ? rounded : undefined;
}
