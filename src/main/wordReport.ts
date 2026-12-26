/** Longer than any word that fits a board. */
export const maxWordLength = 64;

export const maxNoteLength = 200;

/** A word that a player thinks a lexicon is wrong about. */
export interface WordReport {
    readonly lexicon: string;
    readonly word: string;
    /** Whether the lexicon has it, and shouldn't. Otherwise it lacks it, and shouldn't. */
    readonly isInLexicon: boolean;
    /** Why, or what it means. It can be empty. */
    readonly note: string;
}

/** Tidy up a word that was typed in, or return nothing if no lexicon could have it. */
export function parseWord(text: string): string | undefined {
    const word = text.trim().toLowerCase().normalize("NFC");
    const isWord = /^(?:(?=\p{Ll})[\p{Script=Latin}\p{Script=Cyrillic}])+$/u.test(word);
    return isWord && word.length <= maxWordLength ? word : undefined;
}
