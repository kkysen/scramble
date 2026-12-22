import {expect, test} from "bun:test";
import {dayNumber, dayOfNumber} from "../src/main/day";
import type {Outcome} from "../src/main/rules";
import {
    addPlayer,
    addResult,
    type Database,
    deletePlayer,
    findPlayer,
    type KnownPlayer,
    playerStats,
    rankingSql,
    readLeaderboard,
    renamePlayer,
} from "./store";
import {TestDatabase} from "./testDatabase";

const day = "2026-12-22";
/** A day some days after `day`. */
const dayAfter = (n: number) => dayOfNumber(dayNumber(day) + n) ?? "";

async function join(db: Database, name: string): Promise<KnownPlayer> {
    const id = crypto.randomUUID();
    await addPlayer(db, id, `hash of ${id}`, name);
    const player = await findPlayer(db, `hash of ${id}`);
    if (!player) {
        throw new Error("the player wasn't added");
    }
    return player;
}

const won = (numMoves: number, time = 0): Outcome => ({result: "won", numMoves, time});
const gaveUp: Outcome = {result: "gaveUp", numMoves: 3, time: 5000};

test("numbers players with exactly the same name in the order they join", async () => {
    const db = new TestDatabase();
    const names = ["Khyber", "Khyber", "khyber", "Someone", "Khyber", "khyber"];
    const players = await Promise.all(names.map(name => join(db, name)));
    expect(players.map(({number}) => number)).toEqual([1, 2, 1, 1, 3, 2]);
    const [, second] = players;
    // The same name keeps its number, and any other name gives a new one, even if only the case changes.
    expect(second && (await renamePlayer(db, second, "Khyber"))).toMatchObject({name: "Khyber", number: 2});
    expect(second && (await renamePlayer(db, second, "khyber"))).toMatchObject({name: "khyber", number: 3});
});

test("only the first result of a day counts", async () => {
    const db = new TestDatabase();
    const player = await join(db, "a");
    const added = await Promise.all([won(9, 1000), won(1), gaveUp].map(outcome => addResult(db, player, day, outcome)));
    const stored = {...won(9, 1000), streak: 1};
    expect(added).toEqual([
        {isNew: true, stored},
        {isNew: false, stored},
        {isNew: false, stored},
    ]);
    expect(await readLeaderboard(db, day)).toMatchObject({won: 1, gaveUp: 0, averageMoves: 9, allTimeWon: 1});
});

test("streaks are right whatever order the days come in", async () => {
    const outcomes = [won(1), won(1), won(1), gaveUp, won(1), won(1)];
    const orders = [
        [0, 1, 2, 3, 4, 5],
        [2, 1, 0, 5, 4, 3],
        [0, 2, 1, 4, 3, 5],
        [1, 2, 0, 3, 5, 4],
    ];
    for (const order of orders) {
        const db = new TestDatabase();
        const player = await join(db, "a");
        for (const n of order) {
            const outcome = outcomes[n];
            // Sent twice, which has to change nothing.
            for (let i = 0; outcome && i < 2; i++) {
                await addResult(db, player, dayAfter(n), outcome);
            }
        }
        const boards = await Promise.all(outcomes.map((_, n) => readLeaderboard(db, dayAfter(n), player)));
        expect(boards.map(({you}) => you?.streak)).toEqual([1, 2, 3, 0, 1, 2]);
        const stats = await Promise.all([2, 3, 5, 6, 7].map(n => playerStats(db, player, dayAfter(n))));
        // It lasts through the next day, until that one is missed.
        expect(stats.map(({currentStreak}) => currentStreak)).toEqual([3, 0, 2, 2, 0]);
        expect(stats[0]).toMatchObject({won: 5, gaveUp: 1, averageMoves: 1, bestStreak: 3});
    }
});

test("ties share a rank, and seconds count but not milliseconds", async () => {
    const db = new TestDatabase();
    const outcomes = [won(5, 2000), won(4, 9999), won(5, 1000), won(4, 9000), gaveUp, won(5, 1999)];
    const players = await Promise.all(outcomes.map((_, i) => join(db, `player ${i}`)));
    await Promise.all(outcomes.map((outcome, i) => players[i] && addResult(db, players[i], day, outcome)));
    const {ranking, won: numWon, gaveUp: numGaveUp} = await readLeaderboard(db, day);
    expect(ranking.map(({rank, name}) => [rank, name])).toEqual([
        [1, "player 1"],
        [1, "player 3"],
        [3, "player 2"],
        [3, "player 5"],
        [5, "player 0"],
    ]);
    expect([numWon, numGaveUp]).toEqual([5, 1]);
    const own = await Promise.all(players.map(player => readLeaderboard(db, day, player)));
    expect(own.map(({you}) => you?.rank)).toEqual([5, 1, 3, 1, null, 3]);
});

test("a player below the top 100 still gets their own rank", async () => {
    const db = new TestDatabase();
    for (let i = 0; i < 101; i++) {
        await addResult(db, await join(db, "a"), day, won(i));
    }
    const last = await join(db, "z");
    await addResult(db, last, day, won(500));
    const {ranking, you} = await readLeaderboard(db, day, last);
    expect(ranking.length).toBe(100);
    expect(you).toMatchObject({rank: 102, name: "z", numMoves: 500});
});

test("reading the ranking doesn't read or sort every result", () => {
    const db = new TestDatabase();
    const plan = db.sqlite.query<{detail: string}, [number]>(`EXPLAIN QUERY PLAN ${rankingSql}`).all(0);
    const details = plan.map(({detail}) => detail).join("\n");
    expect(details).toContain("results_ranking");
    expect(details).not.toContain("SCAN");
    expect(details).not.toContain("TEMP B-TREE");
});

test("deleting a player corrects the totals", async () => {
    const db = new TestDatabase();
    const [a, b] = [await join(db, "a"), await join(db, "b")];
    await addResult(db, a, day, won(4, 4000));
    await addResult(db, b, day, won(8, 1000));
    const before = await readLeaderboard(db, day);
    const c = await join(db, "c");
    await addResult(db, c, day, won(20, 9000));
    await addResult(db, c, dayAfter(1), gaveUp);
    expect(await readLeaderboard(db, day)).toMatchObject({won: 3, allTimeWon: 3});
    await deletePlayer(db, c);
    expect(await readLeaderboard(db, day)).toEqual(before);
    expect(before).toMatchObject({averageMoves: 6, averageTime: 2500, allTimeWon: 2});
    expect(await readLeaderboard(db, dayAfter(1))).toMatchObject({won: 0, gaveUp: 0, averageMoves: null});
    // A result that was being checked meanwhile isn't stored.
    expect(await addResult(db, c, day, won(1))).toBeUndefined();
    // Nor does it go to whoever joins next.
    expect((await join(db, "d")).key).not.toBe(c.key);
});

test("a hidden name is hidden from everyone else", async () => {
    const db = new TestDatabase();
    const player = await join(db, "rude");
    await addResult(db, player, day, won(4));
    db.sqlite.run("UPDATE players SET hidden = 1");
    const {ranking, you} = await readLeaderboard(db, day, player);
    expect(ranking[0]).toMatchObject({id: player.id, name: null, number: null});
    expect(you?.name).toBe("rude");
});
