import {dayNumber, describeDay} from "./day";
import type {FinishedGame} from "./history";
import type {Lexicon} from "./lexicon";
import {hash} from "./random";
import {range} from "./range";
import {describeScore, type GameState, isSolved, type Outcome} from "./rules";
import {dealSeeded} from "./seeded";
import type {Answer} from "./solver";

export const dailyLexiconName = "American English";
export const dailySize = 5;

/**
 * The word whose hash with the seed is the lowest.
 * Unlike picking by its place in the list, adding or removing other words almost never changes it.
 */
function pickWord(words: readonly string[], seed: string): string {
    let picked: string | undefined;
    let lowest = Infinity;
    for (const word of words) {
        const h = hash(`${seed} ${word}`);
        // The order of the list doesn't matter either.
        if (h < lowest || (h === lowest && picked !== undefined && word < picked)) {
            picked = word;
            lowest = h;
        }
    }
    if (picked === undefined) {
        throw new Error(`there are no words to pick from for ${seed}`);
    }
    return picked;
}

/** The daily puzzle of `day`, which is the same for everyone with the same lexicon. */
export function dailyGame(lexicon: Lexicon, day: string): GameState {
    const size = Math.min(dailySize, lexicon.consecutiveLengths().length);
    const solution = range({start: 1, stop: size + 1}).map(length =>
        pickWord(lexicon.wordsOfLength(length), `${day} ${length}`),
    );
    let game = dealSeeded(solution, day);
    // One that starts solved couldn't be played. But a tiny lexicon can have nothing else, so don't try forever.
    for (let attempt = 1; attempt < 100 && isSolved(game, word => lexicon.checkWord(word)); attempt++) {
        game = dealSeeded(solution, day, attempt);
    }
    return game;
}

/**
 * How many days in a row the daily puzzle was won, up to `day`.
 * It still counts up to the day before while the puzzle of `day` isn't finished.
 */
export function streakOf(history: readonly FinishedGame[], day: string): number {
    const results = new Map<number, Outcome["result"]>();
    // Oldest first, and only the first result of a day counts, e.g. when it was played on two devices.
    for (const {daily, outcome} of history) {
        if (daily !== undefined && !results.has(dayNumber(daily))) {
            results.set(dayNumber(daily), outcome.result);
        }
    }
    const last = dayNumber(day);
    let streak = 0;
    for (let n = results.has(last) ? last : last - 1; results.get(n) === "won"; n--) {
        streak++;
    }
    return streak;
}

export function describeStreak(streak: number): string {
    return `Streak: ${streak} ${streak === 1 ? "day" : "days"}`;
}

/** A finished daily puzzle to send to others, without any of its words. */
export function describeResult(
    day: string,
    outcome: Outcome,
    answer: Answer | undefined,
    streak: number,
    url: string,
): string {
    const min = answer?.isFewest ? ` (min ${answer.fewestMoves})` : "";
    return [
        `Scramble, ${describeDay(day)}`,
        `${outcome.result === "won" ? "Won" : "Gave up"} in ${describeScore(outcome)}${min}`,
        streak > 1 && describeStreak(streak),
        url,
    ]
        .filter(Boolean)
        .join("\n");
}
