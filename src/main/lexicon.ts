import {fileSize} from "./fileSize";
import type {LexiconHandle} from "./lexicons";
import {range} from "./range";
import {shuffledString} from "./shuffle";

export interface LexiconSize {
    readonly numWords: number;
    readonly numChars: number;
    readonly numBytes: number;
}

export interface LexiconMetadata {
    readonly name: string;
    readonly size: LexiconSize;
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
        return this
            .lengthRange()
            .filter(length => this.hasLength(length));
    }
    
    consecutiveLengths(): number[] {
        const onePastMaxLength = this
                .lengthRange()
                .find(length => !this.hasLength(length))
            ?? this.maxLengthBound();
        return range({start: 1, stop: onePastMaxLength});
    }
    
    checkWord(word: string): boolean {
        return this.words.has(word);
    }
    
    checkWords(words: readonly string[]): boolean {
        return words.every(word => this.checkWord(word));
    }
    
    wordChecker(): WordChecker {
        return {
            word: word => this.checkWord(word),
            words: words => this.checkWords(words),
        };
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
        return range({stop: size})
            .map(i => this.randomWord(i + 1));
    }
    
    randomShuffledWords(size: number): ShuffledWords {
        return new ShuffledWords(this.randomWords(size));
    }
    
}

export class ShuffledWords {
    
    private _shuffled: readonly string[];
    
    constructor(readonly solution: readonly string[]) {
        this._shuffled = this.shuffle();
    }
    
    get shuffled(): readonly string[] {
        return this._shuffled;
    }
    
    private doShuffle(): readonly string[] {
        const solution = this.solution;
        const letters = shuffledString(solution.join(""));
        const words: string[] = [];
        let start = 0;
        for (let i = 1; i <= solution.length; i++) {
            const end = start + i;
            words.push(letters.slice(start, end));
            start = end;
        }
        return words;
    }
    
    shuffle(): readonly string[] {
        this._shuffled = this.doShuffle();
        return this._shuffled;
    }
    
}

export interface WordChecker {
    
    word(word: string): boolean;
    
    words(words: readonly string[]): boolean;
    
}
