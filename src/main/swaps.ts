/** How many steps to look for the most loops, which can take exponentially long on a huge board. */
const maxSteps = 20_000;

/**
 * The fewest swaps that turn one board into another with the same letters.
 *
 * Each letter that's out of place is an edge, from the letter that's there to the one that should be.
 * The edges split into loops, and a loop of n letters takes n - 1 swaps,
 * so the most loops give the fewest swaps.
 * With repeated letters, there are many ways to split them.
 *
 * On a huge board, it can be a few more than the fewest, but it's always enough swaps, and always the same number.
 */
export function fewestSwaps(from: readonly string[], to: readonly string[]): number {
    const a = [...from.join("")];
    const b = [...to.join("")];
    const letters = [...new Set(a)];
    const indices = new Map(letters.map((letter, i) => [letter, i]));
    const size = letters.length;
    const edges = new Int32Array(size * size);
    let numEdges = 0;
    for (const [i, letter] of a.entries()) {
        const x = indices.get(letter);
        const y = indices.get(b[i] ?? "");
        if (x === undefined || y === undefined) {
            throw new RangeError("the boards don't have the same letters");
        }
        if (x !== y) {
            edges[x * size + y]!++;
            numEdges++;
        }
    }
    return numEdges - mostLoops(edges, size, numEdges);
}

/** The most loops that the edges split into. `edges[x * size + y]` is how many there are from x to y. */
export function mostLoops(edges: Int32Array, size: number, numEdges: number): number {
    // A pair of opposite edges is always worth taking as a loop:
    // if they were in other loops, those would join up into at least as many without them.
    let numPairs = 0;
    for (let x = 0; x < size; x++) {
        for (let y = 0; y < x; y++) {
            const pairs = Math.min(edges[x * size + y]!, edges[y * size + x]!);
            edges[x * size + y]! -= pairs;
            edges[y * size + x]! -= pairs;
            numPairs += pairs;
        }
    }

    let best = 0;
    let numSteps = 0;

    function split(numLoops: number, numLeft: number) {
        best = Math.max(best, numLoops);
        // Without opposite edges, every loop has at least 3.
        const cannotBeat = () => numLoops + Math.floor(numLeft / 3) <= best;
        if (numLeft === 0 || cannotBeat()) {
            return;
        }
        const first = edges.findIndex(count => count > 0);
        const start = Math.floor(first / size);
        const onPath = new Set<number>();

        /** Go on from x until the loop closes, with exactly `length` more edges. */
        function walk(x: number, length: number, loopLength: number) {
            // The first way down always gets to the end, so there is an answer by then.
            if (best > 0 && ++numSteps > maxSteps) {
                return;
            }
            if (length === 1) {
                if (edges[x * size + start]! > 0) {
                    edges[x * size + start]!--;
                    split(numLoops + 1, numLeft - loopLength);
                    edges[x * size + start]!++;
                }
                return;
            }
            onPath.add(x);
            for (let y = 0; y < size && !cannotBeat(); y++) {
                if (edges[x * size + y]! > 0 && y !== start && !onPath.has(y)) {
                    edges[x * size + y]!--;
                    walk(y, length - 1, loopLength);
                    edges[x * size + y]!++;
                }
            }
            onPath.delete(x);
        }

        // Some loop has the first edge, so try all of those, shortest first.
        edges[first]!--;
        for (let length = 3; length <= size && !cannotBeat(); length++) {
            walk(first % size, length - 1, length);
        }
        edges[first]!++;
    }
    split(0, numEdges - 2 * numPairs);
    return numPairs + best;
}
