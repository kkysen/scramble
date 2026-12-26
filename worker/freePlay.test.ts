import {expect, test} from "bun:test";
import type {DealtGame, StandingsOrder} from "../src/main/standings";
import {type Bindings, handle} from "./api";
import {Words} from "./freePlay";
import type {Standings} from "./standings";
import {testAssets} from "./testAssets";
import {TestDatabase} from "./testDatabase";
import {winningMoves, winningMovesOf} from "./testMoves";
import {dailyLexicon} from "./words";

const allow = {limit: async () => ({success: true})};
const kind = {lexicon: "English", size: 4};
const day = "2026-12-22";
const noon = Date.parse("2026-12-22T12:00:00Z");

function makeEnv(): Bindings & {readonly DB: TestDatabase} {
    return {
        DB: new TestDatabase(),
        JOIN_LIMIT: allow,
        SUBMIT_LIMIT: allow,
        GAME_LIMIT: allow,
        REPORT_LIMIT: allow,
        ASSETS: testAssets,
    };
}

async function send(env: Bindings, method: string, path: string, secret?: string, body?: unknown) {
    const request = new Request(`https://worker.test${path}`, {
        method,
        ...(secret !== undefined && {headers: {Authorization: `Bearer ${secret}`}}),
        ...(body !== undefined && {body: JSON.stringify(body)}),
    });
    const response = await handle(request, env, noon);
    const text = await response.text();
    return {status: response.status, json: text === "" ? undefined : JSON.parse(text)};
}

async function join(env: Bindings, name: string): Promise<string> {
    return (await send(env, "POST", "/players", undefined, {name})).json.secret;
}

async function begin(env: Bindings, secret: string, begun: number): Promise<DealtGame[]> {
    const {status, json} = await send(env, "POST", "/games", secret, {...kind, begun});
    expect(status).toBe(200);
    return json.games;
}

function first(games: readonly DealtGame[]): DealtGame {
    const [game] = games;
    if (!game) {
        throw new Error("no games were dealt");
    }
    return game;
}

/** Finish a game, winning it after some shuffles, or giving up. */
function finish(env: Bindings, secret: string, game: DealtGame, numShuffles?: number, time = 5000) {
    const result = numShuffles === undefined ? "gaveUp" : "won";
    const moves = numShuffles === undefined ? [] : winningMovesOf(game, numShuffles);
    return send(env, "POST", "/games/result", secret, {...kind, number: game.number, result, time, moves});
}

async function standings(env: Bindings, order: StandingsOrder, secret?: string, path?: string): Promise<Standings> {
    const query = path ?? "free?lexicon=English&size=4&";
    const {status, json} = await send(env, "GET", `/standings/${query}order=${order}`, secret);
    expect(status).toBe(200);
    return json;
}

test("splitting a lexicon keeps exactly its words", async () => {
    const words = new Words(testAssets, kind.lexicon);
    for (const length of [1, 2, 5, 8]) {
        const sample = dailyLexicon.wordsOfLength(length).slice(0, 50);
        expect(await Promise.all(sample.map(word => words.has(word)))).toEqual(sample.map(() => true));
        expect(dailyLexicon.checkWord(await words.random(length))).toBe(true);
    }
    expect(await words.has("qzxqz")).toBe(false);
    expect(await words.has("a".repeat(40))).toBe(false);
});

test("deals the same few games until they're begun", async () => {
    const env = makeEnv();
    const secret = await join(env, "a");
    const games = await begin(env, secret, 0);
    expect(games.map(({number}) => number)).toEqual([1, 2, 3]);
    expect(games.every(({solution}) => solution.map(word => word.length).join() === "1,2,3,4")).toBe(true);
    expect(await begin(env, secret, 0)).toEqual(games);
    const next = await begin(env, secret, 1);
    expect(next.slice(0, 2)).toEqual(games.slice(1));
    expect(next.map(({number}) => number)).toEqual([2, 3, 4]);
    // No one can begin games that weren't dealt.
    expect((await begin(env, secret, 1000)).map(({number}) => number)).toEqual([5, 6, 7]);
});

test("abandoned games count as played, but not the one being played", async () => {
    const env = makeEnv();
    const secret = await join(env, "a");
    const [one, two] = await begin(env, secret, 0);
    if (!one || !two) {
        throw new Error("no games were dealt");
    }
    await begin(env, secret, 1);
    expect((await standings(env, "best", secret)).you).toBeNull();
    await begin(env, secret, 2);
    expect((await standings(env, "best", secret)).you).toMatchObject({won: 0, played: 1, rank: null});
    expect((await finish(env, secret, two, 0)).status).toBe(201);
    expect((await standings(env, "best", secret)).you).toMatchObject({won: 1, played: 2, rank: 1});
    // Going back to finish it is fine.
    await finish(env, secret, one, 0);
    expect((await standings(env, "best", secret)).you).toMatchObject({won: 2, played: 2});
});

test("only a game's first result counts, and it has to be right", async () => {
    const env = makeEnv();
    const secret = await join(env, "a");
    const other = await join(env, "b");
    const game = first(await begin(env, secret, 0));
    const wrong = {...kind, number: 1, result: "won", time: 5, moves: []};
    expect((await send(env, "POST", "/games/result", secret, wrong)).status).toBe(422);
    expect((await finish(env, secret, {...game, number: 9}, 0)).status).toBe(404);
    expect((await finish(env, other, game, 0)).status).toBe(404);
    const {status, json} = await finish(env, secret, game, 2);
    expect([status, json.numMoves]).toEqual([201, winningMovesOf(game, 2).length]);
    const again = await finish(env, secret, game);
    expect([again.status, again.json]).toEqual([200, json]);
    for (const body of [
        {...kind, lexicon: "constructor", begun: 0},
        {...kind, size: 1, begun: 0},
        {...kind, size: 30, begun: 0},
        {...kind, begun: -1},
    ]) {
        expect((await send(env, "POST", "/games", secret, body)).status).toBe(400);
    }
});

test("ranks by each order", async () => {
    const env = makeEnv();
    const names = new Map<string, string>();
    /** Play games, each won after some shuffles, or given up on. */
    const play = async (name: string, results: readonly (number | undefined)[]) => {
        const secret = await join(env, name);
        names.set(name, secret);
        let games = await begin(env, secret, 0);
        for (const numShuffles of results) {
            const game = first(games);
            expect((await finish(env, secret, game, numShuffles)).status).toBe(201);
            games = await begin(env, secret, game.number);
        }
    };
    // Shuffling enough makes a score surely worse than another.
    await play("lucky", [0]);
    await play("steady", [20, 20, 20, 20, 20]);
    await play("busy", [40, 40, 40, 40, 40, 40, undefined, undefined]);
    await play("quitter", [undefined]);
    const ranked = async (order: StandingsOrder) =>
        (await standings(env, order)).ranking.map(({rank, name}) => `${rank} ${name}`);
    expect(await ranked("best")).toEqual(["1 lucky", "2 steady", "3 busy"]);
    expect(await ranked("won")).toEqual(["1 busy", "2 steady", "3 lucky"]);
    expect(await ranked("average")).toEqual(["1 steady", "2 busy"]);
    expect(await ranked("winRate")).toEqual(["1 steady", "2 busy"]);
    const all = await standings(env, "average", names.get("lucky"));
    expect(all).toMatchObject({numPlayers: 4, won: 12, played: 15, kinds: [kind], you: {name: "lucky", rank: null}});
    expect((await send(env, "GET", "/standings/daily?order=constructor")).status).toBe(400);
});

test("the daily puzzles have all-time standings too, and leaving deletes everything", async () => {
    const env = makeEnv();
    const secret = await join(env, "a");
    const moves = winningMoves(day);
    await send(env, "POST", `/days/${day}/result`, secret, {result: "won", time: 5000, moves});
    await finish(env, secret, first(await begin(env, secret, 0)), 0);
    const daily = await standings(env, "best", secret, "daily?");
    expect(daily).toMatchObject({numPlayers: 1, won: 1, played: 1, ranking: [{rank: 1, bestMoves: moves.length}]});
    expect(daily.kinds).toEqual([kind]);
    expect((await send(env, "DELETE", "/players/me", secret)).status).toBe(204);
    for (const table of ["players", "results", "free_games", "standings"]) {
        expect(env.DB.sqlite.query(`SELECT count(*) AS n FROM ${table}`).get()).toEqual({n: 0});
    }
});
