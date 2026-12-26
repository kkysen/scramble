export interface Position {
    readonly row: number;
    readonly column: number;
}

/** Uppercase a letter for the board, always as exactly one letter. */
export function displayLetter(letter: string): string {
    // `"ß".toUpperCase()` is `SS`, which would be two letters.
    return letter === "ß" ? "ẞ" : letter.toUpperCase();
}

/** A word as the board shows it. */
export function displayWord(word: string): string {
    return [...word].map(displayLetter).join("");
}

export function swapLetters(words: readonly string[], a: Position, b: Position): string[] {
    const rows = words.map(word => [...word]);
    const letterA = rows[a.row]?.[a.column];
    const letterB = rows[b.row]?.[b.column];
    if (letterA === undefined || letterB === undefined) {
        throw new RangeError(`there is no letter at (${a.row}, ${a.column}) or (${b.row}, ${b.column})`);
    }
    return rows.map((row, i) =>
        row
            .map((letter, j) => {
                if (i === a.row && j === a.column) {
                    return letterB;
                }
                if (i === b.row && j === b.column) {
                    return letterA;
                }
                return letter;
            })
            .join(""),
    );
}
