import {type Position, swapLetters} from "./letters";
import {shuffled} from "./shuffle";

/** What the board was before a change, to undo it. */
export interface Step {
    readonly words: readonly string[];
    readonly numMoves: number;
    readonly showingSolution: boolean;
    /** The swap that changed it, or nothing if it was shuffled. */
    readonly swap: readonly [Position, Position] | undefined;
}

/** One game, from its first shuffle to its win. It never changes: each function below returns the next state. */
export interface GameState {
    /** One word of each length, from 1 up. */
    readonly solution: readonly string[];
    readonly words: readonly string[];
    /** The first letter of a swap, once it's tapped. */
    readonly selected: Position | undefined;
    /** The latest move, if the board is still as it left it. */
    readonly lastSwap: readonly [Position, Position] | undefined;
    /** Every change so far that can be undone, oldest first. */
    readonly steps: readonly Step[];
    readonly numMoves: number;
    readonly showingSolution: boolean;
}

/** Shuffle all the letters together, and deal them back out into words of the same lengths. */
function shuffledWords(solution: readonly string[]): string[] {
    const letters = shuffled([...solution.join("")]);
    return solution.map(word => letters.splice(0, [...word].length).join(""));
}

export function startGame(solution: readonly string[]): GameState {
    return {
        solution,
        words: shuffledWords(solution),
        selected: undefined,
        lastSwap: undefined,
        steps: [],
        numMoves: 0,
        showingSolution: false,
    };
}

/** The steps to undo a change to `game`, once it's changed. */
function withStep({steps, words, numMoves, showingSolution}: GameState, swap: Step["swap"]): readonly Step[] {
    return [...steps, {words, numMoves, showingSolution, swap}];
}

export function swap(game: GameState, a: Position, b: Position): GameState {
    return {
        ...game,
        words: swapLetters(game.words, a, b),
        selected: undefined,
        lastSwap: [a, b],
        steps: withStep(game, [a, b]),
        numMoves: game.numMoves + 1,
        showingSolution: false,
    };
}

/** Take back the last swap or shuffle, and its move. */
export function undo(game: GameState): GameState {
    const step = game.steps.at(-1);
    if (!step) {
        return game;
    }
    const {words, numMoves, showingSolution, swap} = step;
    return {
        ...game,
        words,
        numMoves,
        showingSolution,
        selected: undefined,
        // Swapping the same letters again is what takes a swap back.
        lastSwap: swap && [...swap],
        steps: game.steps.slice(0, -1),
    };
}

/** Select a letter, deselect it, or swap it with the one already selected. */
export function tapLetter(game: GameState, position: Position): GameState {
    const {selected} = game;
    if (!selected) {
        return {...game, selected: position};
    }
    if (selected.row === position.row && selected.column === position.column) {
        return {...game, selected: undefined};
    }
    return swap(game, selected, position);
}

/** Shuffle the letters again. The moves so far still count. */
export function shuffleGame(game: GameState): GameState {
    return {
        ...game,
        words: shuffledWords(game.solution),
        selected: undefined,
        lastSwap: undefined,
        steps: withStep(game, undefined),
        showingSolution: false,
    };
}

/** Give up. This can't be undone, since the solution can't be unseen. */
export function showSolution(game: GameState): GameState {
    return {
        ...game,
        words: game.solution,
        selected: undefined,
        lastSwap: undefined,
        steps: [],
        showingSolution: true,
    };
}

/** Any words win, not only the ones in the solution. */
export function isSolved(game: GameState, isWord: (word: string) => boolean): boolean {
    return game.words.every(isWord);
}
