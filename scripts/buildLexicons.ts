// Builds the lexicons in `lexicons/` from their sources. `lexicons/README.md` has their licenses.
// They aren't committed, only their hashes, in `src/main/lexiconIndex.ts`, which this checks them against.
// `--update` saves the new hashes instead, after a change to the sources or to how they're built.
import {createHash} from "node:crypto";
import {existsSync} from "node:fs";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
import type {LexiconMetadata} from "../src/main/lexicon";
import {lexiconIndex} from "../src/main/lexiconIndex";
import {hunspellWords} from "./hunspell";
import {cleanWords} from "./lexiconWords";
import {readDebFile} from "./deb";

const root = join(import.meta.dir, "..");
const cache = join(root, ".scratch/lexiconSources");

/** Each repository is pinned to a commit, so that building again gives the same lexicons. */
const commits = {
    "LibreOffice/dictionaries": "79195b017e6d70151337856c59e7d13d311d6630",
    "OpenTaal/opentaal-wordlist": "b250510dda431785f962019167d1415198ff3905",
    "enz/german-wordlist": "1071d87d9535b57b80ec076c699f2578a28ee9dc",
    "wordnik/wordlist": "46e6215d0f90356afe9c8ba4be347e7e98cb425c",
} as const;

/** The SHA-1 of each Debian package, which is also what Debian's archive of every version finds it by. */
const packages = {
    "wamerican_2020.12.07-4": "32257bc759b52fa6e08f3dcfcd6cbd33e75af4b8",
    "wbritish_2020.12.07-4": "6f8f1196982a87dce8445532600c89c2baf28366",
    "wcatalan_0.20111230b-14": "ebe588cf6897f477a907a6985af9b3b969f602f4",
    "wesperanto_3.7-2": "5937fc6fe5db04cb394a6f64fa0dfc82046fb23d",
    "wfaroese_0.4.2+repack1-7": "cbbb3f7f59936f1d346c0c5546b99832e3ca62cc",
    "wgalician-minimos_0.5-48": "44fd8c22ec679a3c78dde6f72ef3f572a2c9c8cc",
    "witalian_1.10+nmu1": "f47b6bacd7ea9efa7a112963a4715ba13c12723f",
    "wnorwegian_2.2-4": "47251d34c655b26a3464abaa1eeace289d660158",
    "wpolish_20260301-1": "c16e422ad030bed6f49870de9117f59078fa0bd1",
    "wportuguese_20251001-1": "7c7c31f5f6dd3f75971685ab8bec658c4ea49408",
    "wukrainian_1.8.0+dfsg-1": "2b55ef68cc6d7dde88a2806a818bef90e8908e94",
} as const;

/** Download a file, unless it was downloaded before, and give the path that it's saved at. */
async function download(name: string, url: string, sha1?: string): Promise<string> {
    const saved = join(cache, name.replaceAll("/", "_"));
    if (!existsSync(saved)) {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`${name} failed to download: HTTP ${response.status}`);
        }
        const bytes = Buffer.from(await response.arrayBuffer());
        const actual = createHash("sha1").update(bytes).digest("hex");
        if (sha1 !== undefined && actual !== sha1) {
            throw new Error(`${name} has the SHA-1 ${actual} instead of ${sha1}`);
        }
        await mkdir(cache, {recursive: true});
        await writeFile(saved, bytes);
    }
    return saved;
}

async function source(repo: keyof typeof commits, path: string): Promise<string> {
    const name = `${repo}/${commits[repo]}/${path}`;
    return readFile(await download(name, `https://raw.githubusercontent.com/${encodeURI(name)}`), "utf8");
}

/** The words of a file in `/usr/share/dict/` of a Debian package. */
async function debian(name: keyof typeof packages, dict: string): Promise<string[]> {
    const sha1 = packages[name];
    const saved = await download(`${name}.deb`, `https://snapshot.debian.org/file/${sha1}`, sha1);
    return (await readDebFile(await readFile(saved), `./usr/share/dict/${dict}`)).split("\n");
}

async function lines(...args: Parameters<typeof source>): Promise<string[]> {
    return (await source(...args)).split(/\r?\n/);
}

async function libreOffice(path: string): Promise<Iterable<string>> {
    const repo = "LibreOffice/dictionaries";
    return hunspellWords(await source(repo, `${path}.aff`), await source(repo, `${path}.dic`));
}

async function english(): Promise<string[]> {
    const wordnik = (await lines("wordnik/wordlist", "wordlist-20210729.txt")).map(line => line.replaceAll('"', ""));
    // Wordnik lacks some newer words, like `emoji`, and some British spellings.
    const scowl = [
        ...(await debian("wamerican_2020.12.07-4", "american-english")),
        ...(await debian("wbritish_2020.12.07-4", "british-english")),
    ];
    // Wordnik has the words with accents too, but without the accents.
    const plain = scowl.filter(word => /^[a-z]+$/.test(word));
    return [...wordnik, ...cleanWords(plain, {single: "ai"})];
}

/** It has no names, so what's capitalized are nouns. */
async function german(): Promise<string[]> {
    return (await lines("enz/german-wordlist", "words")).map(word => word.toLowerCase());
}

/** The one from LibreOffice lacks some common words, like `siede`, which the one from Debian has. */
async function italian(): Promise<string[]> {
    return [...(await libreOffice("it_IT/it_IT")), ...(await debian("witalian_1.10+nmu1", "italian"))];
}

interface Recipe {
    readonly words: () => Promise<Iterable<string>>;
    /** The only words of one letter, since most sources have the whole alphabet. */
    readonly single: string;
    /** Whether the source is made for word games, so it has no abbreviations or numerals to take out. */
    readonly isForGames?: boolean;
}

const recipes: Readonly<Record<string, Recipe>> = {
    "Bokmaal (Bokmål, Norsk)": {words: () => debian("wnorwegian_2.2-4", "bokmaal"), single: "iå"},
    Brazilian: {words: () => libreOffice("pt_BR/pt_BR"), single: "aeoàéó"},
    Bulgarian: {words: () => libreOffice("bg_BG/bg_BG"), single: "авеиосуя"},
    "Catala (Catalan)": {words: () => debian("wcatalan_0.20111230b-14", "catalan"), single: "aiou"},
    "Danish (Dansk)": {words: () => libreOffice("da_DK/da_DK"), single: "iåø"},
    "Dutch (Nederlands)": {words: () => lines("OpenTaal/opentaal-wordlist", "wordlist.txt"), single: "ou"},
    English: {words: english, single: "ai", isForGames: true},
    Esperanto: {words: () => debian("wesperanto_3.7-2", "esperanto"), single: "ao"},
    "Faroese (Foeroyskt)": {words: () => debian("wfaroese_0.4.2+repack1-7", "faroese"), single: "áí"},
    French: {words: () => libreOffice("fr_FR/dictionaries/fr"), single: "ayàô"},
    "Galician Minimos (Galician)": {
        words: () => debian("wgalician-minimos_0.5-48", "galician-minimos"),
        single: "aeoáéó",
    },
    German: {words: german, single: "oà", isForGames: true},
    Italian: {words: italian, single: "aeioè"},
    Nynorsk: {words: () => debian("wnorwegian_2.2-4", "nynorsk"), single: "iå"},
    Polish: {words: () => debian("wpolish_20260301-1", "polish"), single: "aiouwz"},
    Portuguese: {words: () => debian("wportuguese_20251001-1", "portuguese"), single: "aeoàéó"},
    Spanish: {words: () => libreOffice("es/es_ES"), single: "aeouy"},
    "Swedish (Svenska)": {words: () => libreOffice("sv_SE/dictionaries/sv_SE"), single: "iåö"},
    // Swiss spelling is the same, except that it has no `ß`.
    Swiss: {
        words: async () => (await german()).map(word => word.replaceAll("ß", "ss")),
        single: "oà",
        isForGames: true,
    },
    Ukrainian: {words: () => debian("wukrainian_1.8.0+dfsg-1", "ukrainian"), single: "абвєжзійоуя"},
};

/** What is committed of each lexicon, which is enough to tell whether it was built the same. */
function metadataOf(name: string, text: string): LexiconMetadata {
    const words = text.split("\n");
    return {
        name,
        size: {
            numWords: words.length,
            numChars: words.reduce((sum, word) => sum + word.length, 0),
            numBytes: Buffer.byteLength(text),
        },
        hash: createHash("sha256").update(text).digest("hex").slice(0, 16),
    };
}

async function saveIndex(metadatas: readonly LexiconMetadata[]) {
    const index = Object.fromEntries(metadatas.map(metadata => [metadata.name, metadata]));
    const code = `// Generated by \`just updateLexicons\`.

export const lexiconIndex = ${JSON.stringify(index, null, 4)} as const;

export type LexiconIndex = typeof lexiconIndex;
`;
    await writeFile(join(root, "src/main/lexiconIndex.ts"), code);
}

const isUpdate = process.argv.includes("--update");
const index: Readonly<Record<string, LexiconMetadata>> = lexiconIndex;
const metadatas: LexiconMetadata[] = [];
const changed: string[] = [];
for (const [name, recipe] of Object.entries(recipes).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const path = join(root, "lexicons", `${name}.txt`);
    const expected = index[name]?.hash;
    if (!isUpdate && existsSync(path) && metadataOf(name, await readFile(path, "utf8")).hash === expected) {
        continue;
    }
    const text = cleanWords(await recipe.words(), recipe).join("\n");
    const metadata = metadataOf(name, text);
    console.log(`${name}: ${metadata.size.numWords} words`);
    metadatas.push(metadata);
    if (metadata.hash !== expected && !isUpdate) {
        changed.push(name);
        continue;
    }
    await writeFile(path, text);
}
if (isUpdate) {
    await saveIndex(metadatas);
}
if (changed.length > 0) {
    throw new Error(
        `not the same as in \`src/main/lexiconIndex.ts\`: ${changed.join(", ")}. ` +
            "If that's on purpose, run `just updateLexicons`.",
    );
}
