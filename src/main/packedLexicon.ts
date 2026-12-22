// Lexicons are downloaded packed, which makes them a few times smaller, even once they're compressed.
// Alphabetically, most words start like the one before, so each line has only how much of that to keep, then the rest.
// `cat`, `cats`, `dog` is `0cat`, `3s`, `0dog`.

const zero = "0".charCodeAt(0);

/** Each count is a single character, starting from `0`, so this keeps them all plain ASCII. */
const maxShared = 40;

function sharedLength(a: string, b: string): number {
    const max = Math.min(a.length, b.length, maxShared);
    let length = 0;
    while (length < max && a[length] === b[length]) {
        length++;
    }
    return length;
}

function isSortedWithinLengths(words: readonly string[]): boolean {
    const lastOfLength: (string | undefined)[] = [];
    return words.every(word => {
        const last = lastOfLength[word.length];
        lastOfLength[word.length] = word;
        return last === undefined || last <= word;
    });
}

/**
 * Unpacking keeps the order of the words of each length, but not always the order of the lengths.
 * The daily puzzles are picked by position among the words of each length, so that can't change.
 */
export function packWords(words: readonly string[]): string {
    let previous = "";
    // Any order can be packed, but alphabetical is by far the smallest.
    return (isSortedWithinLengths(words) ? words.toSorted() : words)
        .map(word => {
            const shared = sharedLength(previous, word);
            previous = word;
            return String.fromCharCode(zero + shared) + word.slice(shared);
        })
        .join("\n");
}

export function unpackWords(packed: string): string[] {
    let previous = "";
    return packed.split("\n").map(line => {
        previous = previous.slice(0, line.charCodeAt(0) - zero) + line.slice(1);
        return previous;
    });
}
