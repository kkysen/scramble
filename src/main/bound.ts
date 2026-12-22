import type {Puzzle} from "./solver";

/**
 * Work out a number of moves that no solution can beat, for `maxTime` milliseconds.
 *
 * See `fewestSwaps`: each letter out of place is an edge, and a loop of n edges takes n - 1 swaps.
 * Say that an edge from x to y costs 1/2, plus a skew for x and y that's at most 1/6, and is the opposite from y to x.
 * Then a loop of 2 costs exactly 1, and a loop of n costs at most n * 2/3, which is never more than n - 1.
 * So the edges of a solution never cost more than its swaps.
 *
 * Every solution also uses the same letters. So with any price for each letter,
 * the cheapest word of each row, added up, less the price of all the board's letters, can't be beaten either.
 * That's true whatever the skews and prices are, so this looks for the ones that give the highest number.
 */
export function leastMoves({board, words}: Puzzle, maxTime: number): number {
    const start = performance.now();
    const letters = [...new Set(board.join(""))];
    const numLetters = letters.length;
    const letterIndices = new Map(letters.map((letter, i) => [letter, i]));
    const indicesOf = (word: string) => word.split("").map(letter => letterIndices.get(letter)!);
    const available = new Float64Array(numLetters);
    for (const letter of indicesOf(board.join(""))) {
        available[letter]!++;
    }
    const rows = board.map((boardRow, i) => {
        const rowWords = words[i] ?? [];
        return {
            from: indicesOf(boardRow),
            /** For each letter of every word, where its cost is, by its place in the word. */
            costIndices: Uint16Array.from(
                rowWords.flatMap(word => indicesOf(word).map((letter, place) => place * numLetters + letter)),
            ),
            costs: new Float64Array(rowWords.length),
        };
    });
    if (rows.some(row => row.costs.length === 0)) {
        // The lexicon has changed since the game started.
        return 0;
    }

    const prices = new Float64Array(numLetters);
    const skews = new Float64Array(numLetters * numLetters);
    /** How often each edge is in the cheap words. */
    const flows = new Float64Array(numLetters * numLetters);
    const placeCosts = new Float64Array(board.length * numLetters);
    const placeFlows = new Float64Array(board.length * numLetters);
    let best = 0;
    for (let numSteps = 0; ; numSteps++) {
        const elapsed = (performance.now() - start) / maxTime;
        if (!(elapsed < 1)) {
            // Rounding errors are far smaller than this.
            return Math.ceil(best - 1e-6);
        }
        // Go by all the cheap words at first, and later by only the cheapest.
        const sharpness = 3 + 24 * elapsed;
        let total = 0;
        flows.fill(0);
        for (const {from, costIndices, costs} of rows) {
            for (const [place, x] of from.entries()) {
                for (let y = 0; y < numLetters; y++) {
                    placeCosts[place * numLetters + y] = prices[y]! + (x === y ? 0 : 0.5 + skews[x * numLetters + y]!);
                }
            }
            let min = Infinity;
            for (let word = 0, at = 0; word < costs.length; word++) {
                let cost = 0;
                for (const end = at + from.length; at < end; at++) {
                    cost += placeCosts[costIndices[at]!]!;
                }
                costs[word] = cost;
                min = Math.min(min, cost);
            }
            total += min;
            let sum = 0;
            placeFlows.fill(0);
            for (const [word, cost] of costs.entries()) {
                const weight = Math.exp(-sharpness * (cost - min));
                if (weight > 1e-6) {
                    sum += weight;
                    for (let at = word * from.length; at < (word + 1) * from.length; at++) {
                        placeFlows[costIndices[at]!]! += weight;
                    }
                }
            }
            for (const [place, x] of from.entries()) {
                for (let y = 0; y < numLetters; y++) {
                    flows[x * numLetters + y]! += placeFlows[place * numLetters + y]! / sum;
                }
            }
        }
        for (let y = 0; y < numLetters; y++) {
            total -= prices[y]! * available[y]!;
        }
        best = Math.max(best, total);

        // Raise the prices of letters that the cheap words use too often, and the costs of edges without opposites.
        const step = 0.3 / (1 + numSteps / 15);
        for (let y = 0; y < numLetters; y++) {
            let used = 0;
            for (let x = 0; x < numLetters; x++) {
                used += flows[x * numLetters + y]!;
            }
            prices[y]! += (step * (used - available[y]!)) / Math.sqrt(available[y]!);
            for (let x = 0; x < y; x++) {
                const extra = flows[x * numLetters + y]! - flows[y * numLetters + x]!;
                const skew = Math.max(-1 / 6, Math.min(1 / 6, skews[x * numLetters + y]! + step * extra));
                skews[x * numLetters + y] = skew;
                skews[y * numLetters + x] = -skew;
            }
        }
    }
}
