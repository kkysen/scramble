import type {LexiconIndex} from "./lexiconIndex";

/** What the English Wiktionary calls the language of each lexicon, which has a section on each word's page. */
const languages: Readonly<Record<keyof LexiconIndex, string>> = {
    "Bokmaal (Bokmål, Norsk)": "Norwegian Bokmål",
    Brazilian: "Portuguese",
    Bulgarian: "Bulgarian",
    "Catala (Catalan)": "Catalan",
    "Danish (Dansk)": "Danish",
    "Dutch (Nederlands)": "Dutch",
    English: "English",
    Esperanto: "Esperanto",
    "Faroese (Foeroyskt)": "Faroese",
    French: "French",
    "Galician Minimos (Galician)": "Galician",
    German: "German",
    Italian: "Italian",
    Nynorsk: "Norwegian Nynorsk",
    Polish: "Polish",
    Portuguese: "Portuguese",
    Spanish: "Spanish",
    "Swedish (Svenska)": "Swedish",
    Swiss: "German",
    Ukrainian: "Ukrainian",
};

/** Where to read what a word means, in English. */
export function wiktionaryUrl(lexiconName: string, word: string): string {
    // Searching goes right to the word's page if there is one, even if it's capitalized there, like German nouns.
    const query = new URLSearchParams({search: word, go: "Go"});
    const language = new Map(Object.entries(languages)).get(lexiconName);
    const section = language === undefined ? "" : `#${encodeURIComponent(language.replaceAll(" ", "_"))}`;
    return `https://en.wiktionary.org/wiki/Special:Search?${query}${section}`;
}
