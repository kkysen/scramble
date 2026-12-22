import {dailyGame} from "../src/main/daily";
import type {Position} from "../src/main/letters";
import {type GameState, isSolved, swap} from "../src/main/rules";
import {dealSeeded, shuffleSeeded} from "../src/main/seeded";
import type {DealtGame} from "../src/main/standings";
import type {Move} from "../src/main/submission";
import {dailyLexicon} from "./words";

function isWon(game: GameState): boolean {
    return isSolved(game, word => dailyLexicon.checkWord(word));
}

/** The first swap that puts a letter where the hidden words have it. */
function nextSwap({solution, words}: GameState): readonly [Position, Position] {
    const positions = solution.flatMap((word, row) => [...word].map((_, column) => ({row, column})));
    const wrong = positions.filter(({row, column}) => words[row]?.[column] !== solution[row]?.[column]);
    const [a] = wrong;
    const b = a && wrong.find(({row, column}) => words[row]?.[column] === solution[a.row]?.[a.column]);
    if (!a || !b) {
        throw new Error("the board is already the hidden words");
    }
    return [a, b];
}

/** Moves that win a day's puzzle, after shuffling it a few times first. */
export function winningMoves(day: string, numShuffles = 0): Move[] {
    return movesToWin(dailyGame(dailyLexicon, day), day, numShuffles);
}

/** The same for a game of free play in American English. */
export function winningMovesOf({solution, seed}: DealtGame, numShuffles = 0): Move[] {
    return movesToWin(dealSeeded(solution, seed), seed, numShuffles);
}

function movesToWin(start: GameState, seed: string, numShuffles: number): Move[] {
    let game = start;
    const moves: Move[] = [];
    for (let i = 0; i < numShuffles; i++) {
        game = shuffleSeeded(game, seed);
        moves.push("shuffle");
    }
    while (!isWon(game)) {
        const [a, b] = nextSwap(game);
        game = swap(game, a, b);
        moves.push([a, b]);
    }
    return moves;
}
