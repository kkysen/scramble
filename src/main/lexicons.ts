import {defaultLexiconName} from "./defaultLexicon";
import {globals} from "./globals";
import {Lexicon, type LexiconMetadata, LexiconMetadataImpl, type LexiconMetadataPlus} from "./lexicon";
import {savedLexicon, saveLexicon} from "./lexiconCache";
import {lexiconIndex} from "./lexiconIndex";
import type {MaybePromise} from "./maybePromise";
import {unpackWords} from "./packedLexicon";

export interface LexiconHandle<
    Metadata extends LexiconMetadata = LexiconMetadata,
> extends LexiconMetadataPlus<Metadata> {
    getCachedPromise(): MaybePromise<Lexicon<Metadata>> | undefined;

    getCached(): Lexicon<Metadata> | undefined;

    get(): MaybePromise<Lexicon<Metadata>>;
}

class LexiconHandleImpl<Metadata extends LexiconMetadata>
    extends LexiconMetadataImpl<Metadata>
    implements LexiconHandle<Metadata>
{
    private lexicon: MaybePromise<Lexicon<Metadata>> | undefined = undefined;

    private urlIn(dir: string): string {
        return `${import.meta.env.BASE_URL}${dir}/${this.name}.txt?v=${this.hash}`;
    }

    private async load(): Promise<Lexicon<Metadata>> {
        // Lexicons are saved unpacked, under the URL they were downloaded from before they were packed,
        // so the ones saved back then still work.
        const savedUrl = this.urlIn("lexicons");
        const saved = await savedLexicon(savedUrl);
        if (saved !== undefined) {
            return new Lexicon(this, saved.split("\n"));
        }
        const response = await fetch(this.urlIn("lexicons/packed"));
        if (!response.ok) {
            throw new Error(`the ${this} failed to download: HTTP ${response.status}`);
        }
        const text = await response.text();
        if (text.startsWith("<!DOCTYPE html>")) {
            throw new Error(`the ${this} doesn't actually exist on the server`);
        }
        const words = unpackWords(text);
        const lexicon = new Lexicon(this, words);
        // Don't wait for this, since the lexicon can be played already.
        void saveLexicon(savedUrl, words.join("\n"));
        return lexicon;
    }

    getCachedPromise(): MaybePromise<Lexicon<Metadata>> | undefined {
        return this.lexicon;
    }

    getCached(): Lexicon<Metadata> | undefined {
        if (this.lexicon instanceof Promise) {
            return;
        }
        return this.lexicon;
    }

    get(): MaybePromise<Lexicon<Metadata>> {
        if (this.lexicon) {
            return this.lexicon;
        }
        const lexiconPromise = this.load();
        this.lexicon = lexiconPromise;
        lexiconPromise.then(
            lexicon => (this.lexicon = lexicon),
            // Forget the failure, so that the next `get` tries again. The caller handles the error itself.
            () => (this.lexicon = undefined),
        );
        return lexiconPromise;
    }
}

class Lexicons<Index extends {[key: string]: LexiconMetadata}> {
    readonly handles: {readonly [K in keyof Index]: LexiconHandle<Index[K]>};
    private readonly defaultNameKey: string;
    private defaultName: keyof Index;

    constructor(index: Index, fallbackName: keyof Index) {
        const handles: {[K in keyof Index]?: LexiconHandle<Index[K]>} = {};
        const entries = Object.entries(index) as unknown as readonly [keyof Index, Index[keyof Index]][];
        for (const [name, metadata] of entries) {
            if (name !== metadata.name) {
                throw new Error(`${String(name)} !== ${metadata.name}`);
            }
            handles[name] = new LexiconHandleImpl(metadata);
        }
        this.handles = handles as {readonly [K in keyof Index]: LexiconHandle<Index[K]>};
        this.defaultNameKey = "scramble.lexicon.saved"; // `scramble.js` writes to `scramble.lexicon.default`
        this.defaultName = this.getSavedName() ?? fallbackName;
    }

    [Symbol.iterator](): IterableIterator<LexiconHandle<Index[keyof Index]>> {
        const handles = Object.values(this.handles) as unknown as readonly [LexiconHandle<Index[keyof Index]>];
        return handles[Symbol.iterator]();
    }

    isName(name: string | number | symbol): name is keyof Index {
        return Object.hasOwn(this.handles, name);
    }

    nameError(name: string): Error {
        const names = [...this].map(e => e.name);
        return new Error(`the Lexicon ${name} doesn't exist in {${names.join(", ")}}`);
    }

    isMetadata(metadata: LexiconMetadata): metadata is Index[keyof Index] {
        return this.isName(metadata.name);
    }

    private getSavedName(): keyof Index | undefined {
        // store default in localStorage so you resume with the previous default
        // use localStorage since it's synchronous, so don't need to use async-await here
        // since the data I'm storing is so small, just a name, that shouldn't be a problem at all
        const defaultName = localStorage.getItem(this.defaultNameKey);
        if (defaultName !== null && this.isName(defaultName)) {
            return defaultName;
        }
        return undefined;
    }

    updateDefault(metadata: Index[keyof Index]) {
        this.defaultName = metadata.name;
        localStorage.setItem(this.defaultNameKey, this.defaultName as string);
    }

    tryUpdateDefault(metadata: LexiconMetadata) {
        if (!this.isMetadata(metadata)) {
            throw this.nameError(metadata.name);
        }
        this.updateDefault(metadata);
    }

    tryGet(name: string): LexiconHandle<Index[keyof Index]> {
        if (!this.isName(name)) {
            throw this.nameError(name);
        }
        const key: keyof Index = name;
        return this.handles[key];
    }

    default(): LexiconHandle<Index[keyof Index]> {
        return this.handles[this.defaultName];
    }
}

export const lexicons = new Lexicons(lexiconIndex, defaultLexiconName(navigator.languages));

globals({lexicons});
