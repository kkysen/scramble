import {seededRandom} from "./random";
import {type GameState, shuffledWords, shuffleGame, startGame} from "./rules";

/** Deal a board of the hidden words that is the same every time for the same seed. `attempt` gives another one. */
export function dealSeeded(solution: readonly string[], seed: string, attempt = 0): GameState {
    return startGame(solution, seededRandom(`${seed} start ${attempt}`));
}

/** The random numbers of a game's shuffle, after `numShuffles` others. */
function shuffleRandom(seed: string, numShuffles: number): () => number {
    return seededRandom(`${seed} shuffle ${numShuffles}`);
}

/** The board that `shuffleSeeded` gives after `numShuffles` other shuffles, whatever the board was before. */
export function boardOfShuffle(solution: readonly string[], seed: string, numShuffles: number): string[] {
    return shuffledWords(solution, shuffleRandom(seed, numShuffles));
}

/** Shuffle a board. The first shuffle always gives the same board for the same seed, and so on, so none are luckier. */
export function shuffleSeeded(game: GameState, seed: string): GameState {
    const numShuffles = game.steps.filter(step => step.swap === undefined && !step.isReset).length;
    return shuffleGame(game, shuffleRandom(seed, numShuffles));
}
