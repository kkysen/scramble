export function shuffle<T>(a: T[]) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        // `i` and `j` are always in bounds, and `T` itself can include `undefined`, so there is nothing to check.
        const temp = a[i] as T;
        a[i] = a[j] as T;
        a[j] = temp;
    }
}

export function shuffled<T>(a: readonly T[]): T[] {
    const b = [...a];
    shuffle(b);
    return b;
}

export function shuffledString(s: string): string {
    const a = [...s];
    shuffle(a);
    return a.join("");
}
