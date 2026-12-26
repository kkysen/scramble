import {type Position, swapLetters} from "./letters";
import {shuffled} from "./shuffle";
import type {DealtGame} from "./standings";
import {formatTime, wholeSeconds} from "./time";

/** What the board was before a change, to undo it. */
export interface Step {
    readonly words: readonly string[];
    readonly numMoves: number;
    /** The swap that changed it, or nothing if it was shuffled. */
    readonly swap: readonly [Position, Position] | undefined;
}

/** How a game ended, and the score it ended with. */
export interface Outcome {
    readonly result: "won" | "gaveUp";
    readonly numMoves: number;
    /** How long it was played for, in milliseconds. */
    readonly time: number;
}

/** Sorts better scores first: fewer moves, and then less time, in seconds since that's what is shown. */
export function compareScores(a: Outcome, b: Outcome): number {
    return a.numMoves - b.numMoves || wholeSeconds(a.time) - wholeSeconds(b.time);
}

/** The fastest first, and then the fewest moves. */
export function compareTimes(a: Outcome, b: Outcome): number {
    return wholeSeconds(a.time) - wholeSeconds(b.time) || a.numMoves - b.numMoves;
}

/** Averages have a fraction of a move, so they are rounded to a tenth. */
export function describeScore({numMoves, time}: Pick<Outcome, "numMoves" | "time">): string {
    return `${countMoves(Math.round(numMoves * 10) / 10)} and ${formatTime(time)}`;
}

export function countMoves(numMoves: number): string {
    return `${numMoves} ${numMoves === 1 ? "move" : "moves"}`;
}

/** One game, from its first shuffle on. It never changes: each function below returns the next state. */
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
    /** The boards of the shuffles undone since the last swap, the next to shuffle to again last. */
    readonly undoneShuffles: readonly (readonly string[])[];
    readonly numMoves: number;
    /** How long it has been played for, in milliseconds. Undo doesn't take it back. */
    readonly time: number;
    /** Set once the game ends, and then never changed, whatever happens to the board. */
    readonly outcome: Outcome | undefined;
    /** Its number and seed, if it's a game of free play that the leaderboard dealt. */
    readonly ranked?: Pick<DealtGame, "number" | "seed">;
}

/** Shuffle all the letters together, and deal them back out into words of the same lengths. */
export function shuffledWords(solution: readonly string[], random?: () => number): string[] {
    const letters = shuffled([...solution.join("")], random);
    return solution.map(word => letters.splice(0, [...word].length).join(""));
}

/** `random` deals the board, instead of `Math.random`. */
export function startGame(solution: readonly string[], random?: () => number): GameState {
    return {
        solution,
        words: shuffledWords(solution, random),
        selected: undefined,
        lastSwap: undefined,
        steps: [],
        undoneShuffles: [],
        numMoves: 0,
        time: 0,
        outcome: undefined,
    };
}

/** The board that the game started with. */
export function firstBoard({steps, words}: GameState): readonly string[] {
    return steps[0]?.words ?? words;
}

/** The steps to undo a change to `game`, once it's changed. */
function withStep({steps, words, numMoves}: GameState, swap: Step["swap"]): readonly Step[] {
    return [...steps, {words, numMoves, swap}];
}

export function swap(game: GameState, a: Position, b: Position): GameState {
    return {
        ...game,
        words: swapLetters(game.words, a, b),
        selected: undefined,
        lastSwap: [a, b],
        steps: withStep(game, [a, b]),
        undoneShuffles: [],
        numMoves: game.numMoves + 1,
    };
}

/** Mid-game, only a shuffle can be undone. Once the game has ended, everything can be. */
export function canUndo({steps, outcome}: GameState): boolean {
    const step = steps.at(-1);
    return step !== undefined && (outcome !== undefined || step.swap === undefined);
}

/** Take back the last change and its move, if it can be. The outcome stays. */
export function undo(game: GameState): GameState {
    const step = game.steps.at(-1);
    if (!step || !canUndo(game)) {
        return game;
    }
    const {words, numMoves, swap} = step;
    return {
        ...game,
        words,
        numMoves,
        selected: undefined,
        // Swapping the same letters again is what takes a swap back.
        lastSwap: swap && [...swap],
        steps: game.steps.slice(0, -1),
        // Mid-game, only shuffles can be undone. After the end, the score is locked, so there's nothing to keep fair.
        undoneShuffles: game.outcome ? [] : [...game.undoneShuffles, game.words],
    };
}

/** Count more time played, unless the game has ended. */
export function addTime(game: GameState, time: number): GameState {
    return game.outcome ? game : {...game, time: game.time + time};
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

/**
 * Shuffle the letters again, which costs a move, like a swap.
 * After undoing a shuffle, this gives the same board again,
 * or undoing and shuffling over and over would be a free way to an easy board.
 */
export function shuffleGame(game: GameState, random?: () => number): GameState {
    return {
        ...game,
        words: game.undoneShuffles.at(-1) ?? shuffledWords(game.solution, random),
        selected: undefined,
        lastSwap: undefined,
        steps: withStep(game, undefined),
        undoneShuffles: game.undoneShuffles.slice(0, -1),
        numMoves: game.numMoves + 1,
    };
}

/**
 * Start over from the first board, without any moves. The time and the outcome stay.
 * The shuffles since then give the same boards again, or starting over would be a free way to other ones.
 */
export function reset(game: GameState): GameState {
    const {steps, words, undoneShuffles, outcome} = game;
    const shuffles = steps.flatMap(({swap}, i) => (swap ? [] : [steps[i + 1]?.words ?? words]));
    return {
        ...game,
        words: firstBoard(game),
        selected: undefined,
        lastSwap: undefined,
        steps: [],
        // Once it has ended, giving up is one of the steps too, and there's nothing to keep fair.
        undoneShuffles: outcome ? [] : [...undoneShuffles, ...shuffles.reverse()],
        numMoves: 0,
    };
}

/** Show the solution, unless the game has already ended. */
export function giveUp(game: GameState): GameState {
    if (game.outcome) {
        return game;
    }
    return {
        ...game,
        words: game.solution,
        selected: undefined,
        lastSwap: undefined,
        steps: withStep(game, undefined),
        outcome: {result: "gaveUp", numMoves: game.numMoves, time: game.time},
    };
}

/** Any words win, not only the ones in the solution. */
export function isSolved(game: GameState, isWord: (word: string) => boolean): boolean {
    return game.words.every(isWord);
}

/** End the game if it has just been won. */
export function checkWin(game: GameState, isWord: (word: string) => boolean): GameState {
    if (game.outcome || !isSolved(game, isWord)) {
        return game;
    }
    return {...game, outcome: {result: "won", numMoves: game.numMoves, time: game.time}};
}
