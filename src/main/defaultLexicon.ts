import type {LexiconIndex} from "./lexiconIndex";

type LexiconName = keyof LexiconIndex;

/** The default lexicon for each lowercase BCP 47 language tag. */
const lexiconsByLanguage: ReadonlyMap<string, LexiconName> = new Map<string, LexiconName>([
    ["en-gb", "British English"],
    ["en-ca", "Canadian English"],
    ["pt-br", "Brazilian"],
    ["pt-pt", "Portuguese"],
    ["de-ch", "Swiss"],

    ["ca", "Catala (Catalan)"],
    ["da", "Danish (Dansk)"],
    ["de", "Ngerman"],
    ["en", "American English"],
    ["es", "Spanish"],
    ["fo", "Faroese (Foeroyskt)"],
    ["fr", "French"],
    ["gl", "Galician Minimos (Galician)"],
    ["gsw", "Swiss"],
    ["it", "Italian"],
    ["nl", "Dutch (Nederlands)"],
    ["pl", "Polish"],
    ["sv", "Swedish (Svenska)"],
    ["uk", "Ukrainian"],
]);

/** Pick the lexicon for the first of the user's preferred `languages` that has one. */
export function defaultLexiconName(languages: readonly string[]): LexiconName {
    for (const language of languages) {
        // Safari has given lowercase tags.
        const tag = language.toLowerCase();
        const base = tag.split("-", 1)[0] ?? tag;
        const name = lexiconsByLanguage.get(tag) ?? lexiconsByLanguage.get(base);
        if (name !== undefined) {
            return name;
        }
    }
    return "American English";
}
