/** Real words that are also Roman numerals, in any of the languages. */
const numeralWords: ReadonlySet<string> = new Set(["ci", "di", "dix", "li", "liv", "mi", "mix", "vi"]);

function isNumeral(word: string): boolean {
    return /^m{0,3}(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/.test(word) && !numeralWords.has(word);
}

/** Whether it has a vowel, with or without an accent. Without one, it's almost always an abbreviation, like `kg`. */
function hasVowel(word: string): boolean {
    return /[aeiouyæøœаеиоуъюяєі]/.test(word.normalize("NFD"));
}

interface CleanOptions {
    /** The letters that are words by themselves. */
    readonly single: string;
    /** Whether to trust that there are no abbreviations or numerals. */
    readonly isForGames?: boolean;
}

/** The words that can be played, in the order that lexicons are saved in: by length, and then alphabetical. */
export function cleanWords(words: Iterable<string>, {single, isForGames = false}: CleanOptions): string[] {
    const clean = new Set(single);
    for (const raw of words) {
        const word = raw.normalize("NFC");
        // Names are capitalized. Symbols like `ℓ` count as lowercase, but are of no script.
        if (
            word.length > 1 &&
            /^[\p{Ll}&&[\p{Script=Latin}\p{Script=Cyrillic}]]+$/v.test(word) &&
            (isForGames || (hasVowel(word) && !isNumeral(word)))
        ) {
            clean.add(word);
        }
    }
    return [...clean].sort().sort((a, b) => a.length - b.length);
}
