/** Which games of free play are ranked together. */
export interface BoardKind {
    /** The name of the lexicon. */
    readonly lexicon: string;
    readonly size: number;
}

/** What the all-time leaderboards can be sorted by. */
export type StandingsOrder = "best" | "won" | "average" | "winRate";

export const standingsOrders: readonly StandingsOrder[] = ["best", "won", "average", "winRate"];

export function isStandingsOrder(value: unknown): value is StandingsOrder {
    return standingsOrders.some(order => order === value);
}

/** The wins it takes to be ranked by average, and the games by win rate, so that one lucky game isn't enough. */
export const minRanked = 5;

/** Boards of size 1 always start solved. */
export const minRankedSize = 2;

/** A game of free play that the leaderboard dealt, so that its result counts. */
export interface DealtGame {
    /** Counts up from 1, for each player and kind of board. */
    readonly number: number;
    /** Decides the board it starts with, and every shuffle. */
    readonly seed: string;
    readonly solution: readonly string[];
}
