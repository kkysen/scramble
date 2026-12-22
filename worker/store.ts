import {dayNumber} from "../src/main/day";
import {compareScores, type Outcome} from "../src/main/rules";

export type SqlValue = string | number;

export interface Statement {
    bind(...values: SqlValue[]): Statement;
    first<Row>(): Promise<Row | null>;
}

/** The parts of a D1 database used here, so that the tests can run the same SQL without one. */
export interface Database {
    prepare(sql: string): Statement;
    /** Run the statements in order, in one transaction. */
    batch<Row>(statements: Statement[]): Promise<{readonly results: Row[]}[]>;
}

export interface Player {
    /** Public, unlike the secret. */
    readonly id: string;
    readonly name: string;
    /** 1 for the first player with this name, 2 for the next, and so on. */
    readonly number: number;
}

/** A player found by their secret. */
export interface KnownPlayer extends Player {
    /** The ID in the database, which isn't sent to anyone. */
    readonly key: number;
}

export interface StoredResult extends Outcome {
    /** How many days in a row were won, up to this one. */
    readonly streak: number;
}

/** Averages of wins, or null if there are none. */
interface Averages {
    readonly averageMoves: number | null;
    /** In milliseconds. */
    readonly averageTime: number | null;
}

export interface PlayerStats extends Averages {
    readonly won: number;
    readonly gaveUp: number;
    readonly currentStreak: number;
    readonly bestStreak: number;
}

export interface RankedWin {
    readonly rank: number;
    readonly id: string;
    /** The name and its number are null if the name is hidden. */
    readonly name: string | null;
    readonly number: number | null;
    readonly numMoves: number;
    readonly time: number;
    readonly streak: number;
}

export interface Leaderboard extends Averages {
    readonly won: number;
    readonly gaveUp: number;
    /** The daily puzzles solved by anyone, on any day. */
    readonly allTimeWon: number;
    readonly ranking: readonly RankedWin[];
    /** The asking player's own result, whether or not it's in `ranking`. Giving up has no rank. */
    readonly you: (Player & StoredResult & {readonly rank: number | null}) | null;
}

export const maxRanked = 100;

const playerColumns = "id AS key, public_id AS id, name, number";

interface ResultRow {
    readonly won: number;
    readonly numMoves: number;
    readonly time: number;
    readonly streak: number;
}

const resultColumns = "won, num_moves AS numMoves, time, streak";

function storedResult({won, numMoves, time, streak}: ResultRow): StoredResult {
    return {result: won ? "won" : "gaveUp", numMoves, time, streak};
}

function publicPlayer({id, name, number}: KnownPlayer): Player {
    return {id, name, number};
}

export async function addPlayer(db: Database, id: string, secretHash: string, name: string): Promise<Player> {
    // One statement, so that two players joining at once can't get the same number.
    const player = await db
        .prepare(
            `INSERT INTO players (public_id, secret_hash, name, number)
            SELECT ?1, ?2, ?3, coalesce(max(number), 0) + 1 FROM players WHERE name = ?3
            RETURNING public_id AS id, name, number`,
        )
        .bind(id, secretHash, name)
        .first<Player>();
    if (!player) {
        throw new Error("the new player wasn't stored");
    }
    return player;
}

export function findPlayer(db: Database, secretHash: string): Promise<KnownPlayer | null> {
    return db
        .prepare(`SELECT ${playerColumns} FROM players WHERE secret_hash = ?1`)
        .bind(secretHash)
        .first<KnownPlayer>();
}

/** Returns nothing if the player was deleted in the meantime. */
export function renamePlayer(db: Database, {key}: KnownPlayer, name: string): Promise<Player | null> {
    // Keeping the same name keeps the number.
    return db
        .prepare(
            `UPDATE players SET name = ?2, number = CASE
                WHEN name = ?2 THEN number
                ELSE (SELECT coalesce(max(number), 0) + 1 FROM players WHERE name = ?2)
            END
            WHERE id = ?1
            RETURNING public_id AS id, name, number`,
        )
        .bind(key, name)
        .first<Player>();
}

export async function deletePlayer(db: Database, {key}: KnownPlayer): Promise<void> {
    // The triggers take the results off the totals.
    await db.batch([
        db.prepare("DELETE FROM results WHERE player_id = ?1").bind(key),
        db.prepare("DELETE FROM free_games WHERE player_id = ?1").bind(key),
        db.prepare("DELETE FROM standings WHERE player_id = ?1").bind(key),
        db.prepare("DELETE FROM players WHERE id = ?1").bind(key),
    ]);
}

function selectResult(db: Database, {key}: KnownPlayer, day: string): Statement {
    return db
        .prepare(`SELECT ${resultColumns} FROM results WHERE player_id = ?1 AND day = ?2`)
        .bind(key, dayNumber(day));
}

export async function findResult(db: Database, player: KnownPlayer, day: string): Promise<StoredResult | undefined> {
    const row = await selectResult(db, player, day).first<ResultRow>();
    return row ? storedResult(row) : undefined;
}

/**
 * Store a checked result, unless the day already has one, and return the one stored.
 * Returns nothing if the player was deleted in the meantime.
 */
export async function addResult(
    db: Database,
    player: KnownPlayer,
    day: string,
    {result, numMoves, time}: Outcome,
): Promise<{readonly isNew: boolean; readonly stored: StoredResult} | undefined> {
    const [added, , stored] = await db.batch<ResultRow>([
        db
            .prepare(
                `INSERT INTO results (player_id, day, won, num_moves, time, streak)
                SELECT id, ?2, ?3, ?4, ?5, CASE ?3 WHEN 0 THEN 0 ELSE 1 + coalesce(
                    (SELECT streak FROM results WHERE player_id = ?1 AND day = ?2 - 1), 0
                ) END
                FROM players WHERE id = ?1
                ON CONFLICT (player_id, day) DO NOTHING
                RETURNING ${resultColumns}`,
            )
            .bind(player.key, dayNumber(day), result === "won" ? 1 : 0, numMoves, time),
        // If later days came first, their streak started the day after this one, so it goes on from this one's.
        // Doing this again changes nothing, since the streak then starts earlier.
        db
            .prepare(
                `UPDATE results SET streak = streak + (
                    SELECT streak FROM results WHERE player_id = ?1 AND day = ?2
                )
                WHERE player_id = ?1 AND day > ?2 AND won = 1 AND streak = day - ?2
                    AND EXISTS (SELECT 1 FROM results WHERE player_id = ?1 AND day = ?2)`,
            )
            .bind(player.key, dayNumber(day)),
        selectResult(db, player, day),
    ]);
    const row = stored?.results[0];
    return row && {isNew: added?.results.length === 1, stored: storedResult(row)};
}

/** A player's own totals. The current streak is up to `day`, or the day before if `day` isn't finished. */
export async function playerStats(db: Database, {key}: KnownPlayer, day: string): Promise<PlayerStats> {
    const [totals, current] = await db.batch<Partial<PlayerStats>>([
        db
            .prepare(
                `SELECT
                    count(*) FILTER (WHERE won = 1) AS won,
                    count(*) FILTER (WHERE won = 0) AS gaveUp,
                    avg(num_moves) FILTER (WHERE won = 1) AS averageMoves,
                    avg(time) FILTER (WHERE won = 1) AS averageTime,
                    max(streak) AS bestStreak
                FROM results WHERE player_id = ?1`,
            )
            .bind(key),
        db
            .prepare(
                `SELECT streak AS currentStreak FROM results
                WHERE player_id = ?1 AND day BETWEEN ?2 - 1 AND ?2 ORDER BY day DESC LIMIT 1`,
            )
            .bind(key, dayNumber(day)),
    ]);
    const {won, gaveUp, averageMoves, averageTime, bestStreak} = totals?.results[0] ?? {};
    return {
        won: won ?? 0,
        gaveUp: gaveUp ?? 0,
        averageMoves: averageMoves ?? null,
        averageTime: averageTime ?? null,
        currentStreak: current?.results[0]?.currentStreak ?? 0,
        bestStreak: bestStreak ?? 0,
    };
}

interface RankedRow extends Player, ResultRow {
    readonly hidden: number;
}

/** Ties share a rank, and the next rank skips as many. `rows` are the best ones, in order. */
function rankWins(rows: readonly RankedRow[]): RankedWin[] {
    let rank = 0;
    let previous: Outcome | undefined;
    return rows.map((row, i) => {
        const result = storedResult(row);
        if (!previous || compareScores(previous, result) !== 0) {
            rank = i + 1;
        }
        previous = result;
        const {id, name, number, hidden} = row;
        const {numMoves, time, streak} = result;
        return {rank, id, name: hidden ? null : name, number: hidden ? null : number, numMoves, time, streak};
    });
}

/** The best wins of a day, in the same order as `compareScores`. */
export const rankingSql = `SELECT public_id AS id, name, number, hidden, ${resultColumns}
    FROM results JOIN players ON players.id = player_id
    WHERE day = ?1 AND won = 1
    ORDER BY num_moves, time / 1000, player_id LIMIT ${maxRanked}`;

type TotalsRow = Pick<Leaderboard, "won" | "gaveUp" | "averageMoves" | "averageTime" | "allTimeWon">;
type OwnRow = ResultRow & {readonly rank: number | null};

export async function readLeaderboard(db: Database, day: string, player?: KnownPlayer): Promise<Leaderboard> {
    const number = dayNumber(day);
    const [ranking, totals, own] = await db.batch<RankedRow | TotalsRow | OwnRow>([
        db.prepare(rankingSql).bind(number),
        db
            .prepare(
                `SELECT
                    coalesce(days.won, 0) AS won,
                    coalesce(gave_up, 0) AS gaveUp,
                    1.0 * num_moves / nullif(days.won, 0) AS averageMoves,
                    1.0 * time / nullif(days.won, 0) AS averageTime,
                    all_time.won AS allTimeWon
                FROM all_time LEFT JOIN days ON day = ?1`,
            )
            .bind(number),
        ...(player
            ? [
                  db
                      .prepare(
                          `SELECT ${resultColumns}, CASE won WHEN 1 THEN (
                              SELECT count(*) + 1 FROM results AS better
                              WHERE better.day = own.day AND better.won = 1 AND better.num_moves <= own.num_moves
                                  AND (better.num_moves < own.num_moves OR better.time / 1000 < own.time / 1000)
                          ) END AS rank
                          FROM results AS own WHERE player_id = ?1 AND day = ?2`,
                      )
                      .bind(player.key, number),
              ]
            : []),
    ]);
    const total = totals?.results[0] as TotalsRow | undefined;
    const row = own?.results[0] as OwnRow | undefined;
    if (!total) {
        throw new Error("the all-time totals are missing");
    }
    return {
        ...total,
        ranking: rankWins((ranking?.results ?? []) as RankedRow[]),
        you: player && row ? {...publicPlayer(player), ...storedResult(row), rank: row.rank} : null,
    };
}
