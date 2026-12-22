import {fileSize} from "./fileSize";
import type {LexiconHandle} from "./lexicons";
import {range} from "./range";

export interface LexiconSize {
    readonly numWords: number;
    readonly numChars: number;
    readonly numBytes: number;
}

export interface LexiconMetadata {
    readonly name: string;
    readonly size: LexiconSize;
    /** A hash of the word list, which changes whenever it does. */
    readonly hash: string;
}

export interface LexiconMetadataPlus<Metadata extends LexiconMetadata> extends LexiconMetadata {
    readonly metadata: Metadata;

    toString(): string;

    label(): string;
}

export class LexiconMetadataImpl<Metadata extends LexiconMetadata> implements LexiconMetadataPlus<Metadata> {
    constructor(readonly metadata: Metadata) {}

    get name(): string {
        return this.metadata.name;
    }

    get size(): LexiconSize {
        return this.metadata.size;
    }

    get hash(): string {
        return this.metadata.hash;
    }

    toString(): string {
        return `Lexicon "${this.name}"`;
    }

    label(): string {
        return `${this.name} (${this.size.numWords} words, ${fileSize(this.size.numBytes)})`;
    }
}

export class Lexicon<Metadata extends LexiconMetadata = LexiconMetadata> extends LexiconMetadataImpl<Metadata> {
    readonly handle: LexiconHandle<Metadata>;
    private readonly words: ReadonlySet<string>;
    private readonly rawWordsByLength: readonly (readonly string[] | undefined)[];

    constructor(handle: LexiconHandle<Metadata>, words: Iterable<string>) {
        super(handle.metadata);
        this.handle = handle;
        const wordSet = new Set<string>();
        for (const word of words) {
            if (word.length > 0) {
                wordSet.add(word.toLowerCase());
            }
        }
        if (wordSet.size === 0) {
            throw new TypeError(`${handle} has no words`);
        }
        const wordsByLength: (string[] | undefined)[] = [];
        for (const word of wordSet) {
            (wordsByLength[word.length] ??= []).push(word);
        }
        this.words = wordSet;
        this.rawWordsByLength = wordsByLength;
    }

    override toString(): string {
        return `${this.name} Lexicon (${this.words.size} words)`;
    }

    private wordsByLength(length: number): readonly string[] {
        return this.rawWordsByLength[length] ?? [];
    }

    hasLength(length: number): boolean {
        return this.wordsByLength(length).length > 0;
    }

    private maxLengthBound(): number {
        return this.rawWordsByLength.length;
    }

    private lengthRange(): number[] {
        return range({start: 1, stop: this.maxLengthBound()});
    }

    lengths(): number[] {
        return this.lengthRange().filter(length => this.hasLength(length));
    }

    consecutiveLengths(): number[] {
        const onePastMaxLength = this.lengthRange().find(length => !this.hasLength(length)) ?? this.maxLengthBound();
        return range({start: 1, stop: onePastMaxLength});
    }

    checkWord(word: string): boolean {
        return this.words.has(word);
    }

    randomWord(length: number): string {
        const words = this.wordsByLength(length);
        const word = words[(Math.random() * words.length) | 0];
        if (word === undefined) {
            throw new Error(`${this} has no words of length ${length}`);
        }
        return word;
    }

    randomWords(size: number): string[] {
        return range({stop: size}).map(i => this.randomWord(i + 1));
    }
}
