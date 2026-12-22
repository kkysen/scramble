import {expect, test} from "bun:test";
import type {FinishedGame} from "./history";
import {type GameState, giveUp, shuffleGame, swap} from "./rules";
import {bestScore, continueGame, openSession, type Session, startNext, statusOf, undoSession} from "./session";
import {lexiconOf} from "./testLexicon";

const lexicon = lexiconOf(["a", "at", "tea", "team"], "English");
const french = lexiconOf(["a", "la"], "French");

const solution = ["a", "at", "tea"];

/** Unsolved, and one swap of `a` and `b` from solved. */
const game: GameState = {
    solution,
    words: ["t", "aa", "tea"],
    selected: undefined,
    lastSwap: undefined,
    steps: [],
    undoneShuffles: [],
    numMoves: 0,
    outcome: undefined,
};
const a = {row: 0, column: 0};
const b = {row: 1, column: 1};
/** Swapping this with `a` changes nothing about which rows are words. */
const c = {row: 2, column: 0};

const session: Session = {lexicon, size: 3, game, previous: undefined};

function win(numMoves: number, lexicon = "English"): FinishedGame {
    return {endedAt: 0, lexicon, outcome: {result: "won", numMoves}, solution, start: solution, end: solution};
}

/** A session that has won in `numMoves`. */
function won(numMoves: number): Session {
    return {...session, game: {...game, words: solution, numMoves, outcome: {result: "won", numMoves}}};
}

test("a saved game goes on only at its own size", () => {
    expect(openSession(lexicon, 3, game)).toEqual(session);
    const other = openSession(lexicon, 4, game);
    expect(other.game.words).toHaveLength(4);
    expect(other.game.steps).toEqual([]);
    expect(openSession(lexicon, 3, undefined).game.words).toHaveLength(3);
});

test("a size with no words long enough is played as large as it can be, and still remembered", () => {
    const largest = openSession(lexicon, 9, undefined);
    expect(largest.size).toBe(9);
    expect(largest.game.words).toHaveLength(4);
    expect(openSession(lexicon, 9, largest.game).game.words).toEqual(largest.game.words);
});

test("a swap that solves the board wins, but another one doesn't", () => {
    expect(continueGame(session, swap(game, a, b)).game.outcome).toEqual({result: "won", numMoves: 1});
    expect(continueGame(session, swap(game, a, c)).game.outcome).toBeUndefined();
});

test("undo goes back to the previous game, whatever its lexicon and size", () => {
    const played = continueGame(session, swap(game, a, c));
    expect(undoSession(played)).toBeUndefined();
    for (const next of [startNext(played, lexicon, 3), startNext(played, lexicon, 2), startNext(played, french, 3)]) {
        // The last swap isn't animated again.
        expect(undoSession(next)).toEqual({...played, game: {...played.game, lastSwap: undefined}});
    }
});

/** A game that hasn't started solved, unlike a random one can, after another one. */
const next: Session = {...session, previous: {lexicon: french, size: 2, game: {...game, numMoves: 5}}};

test("shuffles of the new game are undone before going back to the previous one", () => {
    const shuffled = {...next, game: shuffleGame(game)};
    const undone = undoSession(shuffled);
    expect(undone?.game.words).toEqual(game.words);
    expect(undone?.previous).toBe(next.previous);
    expect(undone && undoSession(undone)).toMatchObject({lexicon: french, size: 2, game: {numMoves: 5}});
});

test("only a swap drops the previous game", () => {
    expect(continueGame(next, shuffleGame(game)).previous).toBe(next.previous);
    expect(continueGame(next, giveUp(game)).previous).toBe(next.previous);
    expect(continueGame(next, {...game, selected: a}).previous).toBe(next.previous);
    expect(continueGame(next, swap(game, a, c)).previous).toBeUndefined();
});

test("the status says how the game is going", () => {
    const playing = (numMoves: number) => statusOf({...session, game: {...game, numMoves}}, []);
    expect(playing(0)).toBe("Swap letters until every row is a word.");
    expect(playing(1)).toBe("1 move");
    expect(playing(2)).toBe("2 moves");
    expect(statusOf({...session, game: giveUp({...game, numMoves: 1})}, [])).toBe("Gave up in 1 move");
    // The moves after the end don't count.
    const later = won(3);
    expect(statusOf({...later, game: {...later.game, numMoves: 7}}, [win(3)])).toBe("You won in 3 moves!");
});

test("only a win that beats another one is a new best", () => {
    const newBest = "You won in 3 moves! New best!";
    expect(statusOf(won(3), [win(5), win(3)])).toBe(newBest);
    for (const earlier of [[], [win(3)], [win(2)], [win(5, "French")]]) {
        expect(statusOf(won(3), [...earlier, win(3)])).toBe("You won in 3 moves!");
    }
});

test("the best score is of the same lexicon and size", () => {
    expect(bestScore(session, [])).toBeUndefined();
    expect(bestScore(session, [win(5), win(3), win(1, "French")])).toBe(3);
});
