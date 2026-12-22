// Splits every lexicon into the small files that the Worker reads. `wrangler` runs it before it starts or deploys.
import {existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {Lexicon, type LexiconMetadata, LexiconMetadataImpl} from "../src/main/lexicon";
import {lexiconIndex} from "../src/main/lexiconIndex";
import type {LexiconHandle} from "../src/main/lexicons";
import {indexPath, splitLexicon} from "./lexiconFiles";

class FileHandle extends LexiconMetadataImpl<LexiconMetadata> implements LexiconHandle {
    getCachedPromise(): undefined {}

    getCached(): undefined {}

    get(): Lexicon {
        const text = readFileSync(join(import.meta.dir, `../public/lexicons/${this.name}.txt`), "utf8");
        return new Lexicon(this, text.split("\n"));
    }
}

const out = join(import.meta.dir, "lexicons");

// Lexicons that changed or are gone would only take up the number of files allowed.
const hashes = new Set<string>(Object.values(lexiconIndex).map(({hash}) => hash));
for (const old of existsSync(out) ? readdirSync(out).filter(name => !hashes.has(name)) : []) {
    rmSync(join(out, old), {recursive: true});
}

for (const metadata of Object.values(lexiconIndex)) {
    // The index is written last, so if it's there, so is everything else.
    if (existsSync(join(out, indexPath(metadata.hash)))) {
        continue;
    }
    const lexicon = new FileHandle(metadata).get();
    const files = splitLexicon(metadata.hash, lexicon.consecutiveLengths(), length => lexicon.wordsOfLength(length));
    for (const [path, text] of files) {
        mkdirSync(dirname(join(out, path)), {recursive: true});
        writeFileSync(join(out, path), text);
    }
    console.log(`${metadata.name}: ${files.size} files, up to size ${lexicon.consecutiveLengths().length}`);
}
