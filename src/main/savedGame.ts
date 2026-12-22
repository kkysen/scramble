import type {Position} from "./letters";
import type {Lexicon} from "./lexicon";
import type {GameState, Outcome, Step} from "./rules";
import {trySave} from "./storage";

const key = "scramble.game.saved";

export function saveGame(lexicon: Lexicon, game: GameState) {
    trySave(key, {lexicon: lexicon.name, game});
}

/** The saved game, if it's one of this lexicon's. */
export function loadGame(lexicon: Lexicon): GameState | undefined {
    const json = localStorage.getItem(key);
    if (json === null) {
        return undefined;
    }
    try {
        const saved: unknown = JSON.parse(json);
        if (!isObject(saved) || saved["lexicon"] !== lexicon.name) {
            return undefined;
        }
        const game = parseGame(saved["game"]);
        // The lexicon can have changed since.
        return game?.solution.every(word => lexicon.checkWord(word)) ? game : undefined;
    } catch (e) {
        console.warn(e);
        return undefined;
    }
}

/** Another version of the app can have saved it, so check all of it. */
export function parseGame(value: unknown): GameState | undefined {
    // An old save has `showingSolution`, and no outcome, which would otherwise look like an unfinished game.
    if (!isObject(value) || "showingSolution" in value) {
        return undefined;
    }
    // Older saves have no `undoneShuffles`.
    const {solution, words, steps, undoneShuffles = [], numMoves, outcome} = value;
    if (
        !isBoard(solution) ||
        !isBoardOf(words, solution) ||
        !isCount(numMoves) ||
        !(outcome === undefined || isOutcome(outcome)) ||
        !Array.isArray(steps) ||
        !Array.isArray(undoneShuffles) ||
        !undoneShuffles.every(board => isBoardOf(board, solution))
    ) {
        return undefined;
    }
    const parsedSteps = steps.map(step => parseStep(step, solution));
    if (!parsedSteps.every(step => step !== undefined)) {
        return undefined;
    }
    // Leave out the last swap, so that it isn't animated again.
    return {
        solution,
        words,
        selected: undefined,
        lastSwap: undefined,
        steps: parsedSteps,
        undoneShuffles,
        numMoves,
        outcome,
    };
}

function parseStep(value: unknown, solution: readonly string[]): Step | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const {words, numMoves, swap} = value;
    if (!isBoardOf(words, solution) || !isCount(numMoves)) {
        return undefined;
    }
    if (swap === undefined) {
        return {words, numMoves, swap};
    }
    if (!Array.isArray(swap) || swap.length !== 2) {
        return undefined;
    }
    const [a, b]: readonly unknown[] = swap;
    if (!isPosition(a, solution.length) || !isPosition(b, solution.length)) {
        return undefined;
    }
    return {words, numMoves, swap: [a, b]};
}

export function isObject(value: unknown): value is {readonly [key: string]: unknown} {
    return typeof value === "object" && value !== null;
}

export function isCount(value: unknown): value is number {
    return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

export function isOutcome(value: unknown): value is Outcome {
    return isObject(value) && (value["result"] === "won" || value["result"] === "gaveUp") && isCount(value["numMoves"]);
}

function isPosition(value: unknown, size: number): value is Position {
    if (!isObject(value)) {
        return false;
    }
    const {row, column} = value;
    return isCount(row) && isCount(column) && row < size && column <= row;
}

/** Whether it's one word of each length, from 1 up. */
export function isBoard(value: unknown): value is readonly string[] {
    return (
        Array.isArray(value) &&
        value.length > 0 &&
        value.every((word: unknown, i) => typeof word === "string" && [...word].length === i + 1)
    );
}

export function isBoardOf(value: unknown, solution: readonly string[]): value is readonly string[] {
    const letters = (words: readonly string[]) => [...words.join("")].sort().join("");
    return isBoard(value) && value.length === solution.length && letters(value) === letters(solution);
}
