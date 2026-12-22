import {type Position, swapLetters} from "./letters";
import {shuffled} from "./shuffle";

/** One game, from its first shuffle to its win. It never changes: each function below returns the next state. */
export interface GameState {
    /** One word of each length, from 1 up. */
    readonly solution: readonly string[];
    readonly words: readonly string[];
    /** The first letter of a swap, once it's tapped. */
    readonly selected: Position | undefined;
    /** The latest move, if the board is still as it left it. */
    readonly lastSwap: readonly [Position, Position] | undefined;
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
        numMoves: 0,
        showingSolution: false,
    };
}

export function swap(game: GameState, a: Position, b: Position): GameState {
    return {
        ...game,
        words: swapLetters(game.words, a, b),
        selected: undefined,
        lastSwap: [a, b],
        numMoves: game.numMoves + 1,
        showingSolution: false,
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
        showingSolution: false,
    };
}

export function showSolution(game: GameState): GameState {
    return {...game, words: game.solution, selected: undefined, lastSwap: undefined, showingSolution: true};
}

/** Any words win, not only the ones in the solution. */
export function isSolved(game: GameState, isWord: (word: string) => boolean): boolean {
    return game.words.every(isWord);
}
