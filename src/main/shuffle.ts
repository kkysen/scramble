/** `random` gives numbers from 0 up to 1, like `Math.random`. */
export function shuffle<T>(a: T[], random: () => number = Math.random) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        // `i` and `j` are always in bounds, and `T` itself can include `undefined`, so there is nothing to check.
        const temp = a[i] as T;
        a[i] = a[j] as T;
        a[j] = temp;
    }
}

export function shuffled<T>(a: readonly T[], random?: () => number): T[] {
    const b = [...a];
    shuffle(b, random);
    return b;
}
