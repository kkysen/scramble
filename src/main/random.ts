/**
 * A 32-bit hash of `text`: FNV-1a, and then the last steps of MurmurHash3, to mix all of the bits.
 * Changing it changes every daily puzzle.
 */
export function hash(text: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    }
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
}

/** Random numbers that are the same every time for the same seed. */
export function seededRandom(seed: string): () => number {
    let numDrawn = 0;
    return () => hash(`${seed} ${numDrawn++}`) / 2 ** 32;
}
