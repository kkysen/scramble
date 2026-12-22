import type {Outcome} from "../src/main/rules";
import {type BoardKind, type DealtGame, minRanked, type StandingsOrder} from "../src/main/standings";
import {type Database, type KnownPlayer, maxRanked, type Player, type Statement} from "./store";

/** The kind that the daily puzzle's standings are stored as. */
export const dailyKind: BoardKind = {lexicon: "", size: 0};

/** How many games can be dealt ahead, so that a new one starts right away, even offline for a while. */
export const maxDealtAhead = 3;

/** All the games of a kind that a player finished or abandoned. */
export interface Standing {
    /** Null if it takes more games to be ranked in this order. Ties share a rank. */
    readonly rank: number | null;
    readonly id: string;
    /** The name and its number are null if the name is hidden. */
    readonly name: string | null;
    readonly number: number | null;
    readonly won: number;
    /** Including the ones given up on or abandoned. */
    readonly played: number;
    /** The averages and the best are of only the wins, and null if there are none. The times are in milliseconds. */
    readonly averageMoves: number | null;
    readonly averageTime: number | null;
    readonly bestMoves: number | null;
    readonly bestTime: number | null;
}

export interface Standings {
    readonly numPlayers: number;
    readonly won: number;
    readonly played: number;
    readonly ranking: readonly Standing[];
    /** The asking player's own, whether or not it's in `ranking`. */
    readonly you: Standing | null;
    /** Every kind of free play that anyone has finished a game of. */
    readonly kinds: readonly BoardKind[];
}

/** What to sort by, lowest first, and who can be ranked. Whole seconds, like `compareScores`. */
const orders: Readonly<Record<StandingsOrder, {readonly by: string; readonly where: string}>> = {
    best: {by: "best_moves, best_time / 1000", where: "won > 0"},
    won: {by: "-won", where: "won > 0"},
    average: {by: "1.0 * num_moves / won, 1.0 * time / won", where: `won >= ${minRanked}`},
    // Of two with the same rate, more games are harder to keep up.
    winRate: {by: "-1.0 * won / played, -played", where: `played >= ${minRanked}`},
};

type StandingRow = Standing & {readonly hidden: number};
type TotalsRow = Pick<Standings, "numPlayers" | "won" | "played">;

function standingOf({hidden, ...standing}: StandingRow): Standing {
    return hidden ? {...standing, name: null, number: null} : standing;
}

/**
 * This reads the standings of every player of this kind, about three times.
 * The free plan reads 5 million rows a day, so an index for each order is only worth it with very many players.
 */
export async function readStandings(
    db: Database,
    {lexicon, size}: BoardKind,
    order: StandingsOrder,
    player?: KnownPlayer,
): Promise<Standings> {
    const {by, where} = orders[order];
    const columns = `public_id AS id, name, number, hidden, won, played,
        1.0 * num_moves / nullif(won, 0) AS averageMoves, 1.0 * time / nullif(won, 0) AS averageTime,
        best_moves AS bestMoves, best_time AS bestTime`;
    const ranked = `WITH ranked AS (
        SELECT player_id, rank() OVER (ORDER BY ${by}) AS rank
        FROM standings WHERE lexicon = ?1 AND size = ?2 AND ${where}
    )`;
    const [totals, kinds, ranking, own] = await db.batch<TotalsRow | BoardKind | StandingRow>([
        db
            .prepare(
                `SELECT count(*) AS numPlayers, coalesce(sum(won), 0) AS won, coalesce(sum(played), 0) AS played
                FROM standings WHERE lexicon = ?1 AND size = ?2 AND played > 0`,
            )
            .bind(lexicon, size),
        db.prepare(
            "SELECT DISTINCT lexicon, size FROM standings WHERE lexicon <> '' AND played > 0 ORDER BY lexicon, size",
        ),
        db
            .prepare(
                `${ranked} SELECT rank, ${columns}
                FROM ranked JOIN standings USING (player_id) JOIN players ON players.id = player_id
                WHERE lexicon = ?1 AND size = ?2 ORDER BY rank, player_id LIMIT ${maxRanked}`,
            )
            .bind(lexicon, size),
        ...(player
            ? [
                  db
                      .prepare(
                          `${ranked} SELECT (SELECT rank FROM ranked WHERE player_id = ?3) AS rank, ${columns}
                          FROM standings JOIN players ON players.id = player_id
                          WHERE player_id = ?3 AND lexicon = ?1 AND size = ?2 AND played > 0`,
                      )
                      .bind(lexicon, size, player.key),
              ]
            : []),
    ]);
    const total = totals?.results[0] as TotalsRow | undefined;
    if (!total) {
        throw new Error("the totals are missing");
    }
    const row = own?.results[0] as StandingRow | undefined;
    return {
        ...total,
        kinds: (kinds?.results ?? []) as BoardKind[],
        ranking: ((ranking?.results ?? []) as StandingRow[]).map(standingOf),
        // Their own name is never hidden from them.
        you: row ? standingOf({...row, hidden: 0}) : null,
    };
}

interface DealtRow {
    readonly number: number;
    readonly seed: string;
    readonly solution: string;
}

function dealtGame({number, seed, solution}: DealtRow): DealtGame {
    return {number, seed, solution: solution.split(" ")};
}

/** Note that a player has begun every game up to number `begun`, and return the ones dealt after it. */
export async function beginGame(
    db: Database,
    {key}: KnownPlayer,
    {lexicon, size}: BoardKind,
    begun: number,
): Promise<DealtGame[]> {
    const [, , waiting] = await db.batch<DealtRow>([
        db
            .prepare(
                `INSERT INTO standings (player_id, lexicon, size) SELECT id, ?2, ?3 FROM players WHERE id = ?1
                ON CONFLICT DO NOTHING`,
            )
            .bind(key, lexicon, size),
        // Finishing a game begins it too, so this one can't be finished yet.
        db
            .prepare(
                `UPDATE standings SET begun = min(?4, dealt), open = 1
                WHERE player_id = ?1 AND lexicon = ?2 AND size = ?3 AND begun < min(?4, dealt)`,
            )
            .bind(key, lexicon, size, begun),
        db
            .prepare(
                `SELECT number, seed, solution FROM free_games JOIN standings USING (player_id, lexicon, size)
                WHERE player_id = ?1 AND lexicon = ?2 AND size = ?3 AND number > begun ORDER BY number`,
            )
            .bind(key, lexicon, size),
    ]);
    return (waiting?.results ?? []).map(dealtGame);
}

/** Store games just dealt, and return them with their numbers. */
export async function addGames(
    db: Database,
    {key}: KnownPlayer,
    {lexicon, size}: BoardKind,
    games: readonly Omit<DealtGame, "number">[],
): Promise<DealtGame[]> {
    if (games.length === 0) {
        return [];
    }
    const added = await db.batch<DealtRow>(
        games.map(({seed, solution}): Statement => {
            // Another request can have dealt some at the same time.
            return db
                .prepare(
                    `INSERT INTO free_games (player_id, lexicon, size, number, seed, solution)
                    SELECT player_id, lexicon, size, dealt + 1, ?4, ?5 FROM standings
                    WHERE player_id = ?1 AND lexicon = ?2 AND size = ?3 AND dealt - begun < ${maxDealtAhead}
                    RETURNING number, seed, solution`,
                )
                .bind(key, lexicon, size, seed, solution.join(" "));
        }),
    );
    return added.flatMap(({results}) => results.map(dealtGame));
}

interface GameRow {
    readonly seed: string | null;
    readonly solution: string | null;
    readonly won: number | null;
    readonly numMoves: number;
    readonly time: number;
}

/** A game that was dealt to a player: how it ended, or if it hasn't, how to play it. */
export async function findGame(
    db: Database,
    {key}: KnownPlayer,
    {lexicon, size}: BoardKind,
    number: number,
): Promise<{readonly outcome: Outcome} | {readonly game: DealtGame} | undefined> {
    const row = await db
        .prepare(
            `SELECT seed, solution, won, num_moves AS numMoves, time FROM free_games
            WHERE player_id = ?1 AND lexicon = ?2 AND size = ?3 AND number = ?4`,
        )
        .bind(key, lexicon, size, number)
        .first<GameRow>();
    if (!row) {
        return undefined;
    }
    const {seed, solution, won, numMoves, time} = row;
    if (won !== null) {
        return {outcome: {result: won ? "won" : "gaveUp", numMoves, time}};
    }
    return seed === null || solution === null ? undefined : {game: dealtGame({number, seed, solution})};
}

/** Store a checked result, unless the game already has one. */
export async function finishGame(
    db: Database,
    {key}: Pick<KnownPlayer, "key"> & Partial<Player>,
    {lexicon, size}: BoardKind,
    number: number,
    {result, numMoves, time}: Outcome,
): Promise<void> {
    await db
        .prepare(
            `UPDATE free_games SET won = ?5, num_moves = ?6, time = ?7, seed = NULL, solution = NULL
            WHERE player_id = ?1 AND lexicon = ?2 AND size = ?3 AND number = ?4 AND won IS NULL
            RETURNING number`,
        )
        .bind(key, lexicon, size, number, result === "won" ? 1 : 0, numMoves, time)
        .first();
}
