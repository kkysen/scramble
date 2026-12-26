import {expect, test} from "bun:test";
import {type Bindings, handle, networkOf} from "./api";
import {testAssets} from "./testAssets";
import {TestDatabase} from "./testDatabase";
import {winningMoves} from "./testMoves";

const day = "2026-12-22";
const noon = Date.parse("2026-12-22T12:00:00Z");
const win = {result: "won", time: 60_000, moves: winningMoves(day)};

function makeEnv(success = true): Bindings & {readonly DB: TestDatabase} {
    const limiter = {limit: async () => ({success})};
    return {
        DB: new TestDatabase(),
        JOIN_LIMIT: limiter,
        SUBMIT_LIMIT: limiter,
        GAME_LIMIT: limiter,
        REPORT_LIMIT: limiter,
        ASSETS: testAssets,
    };
}

interface Options {
    readonly secret?: string;
    readonly body?: unknown;
    readonly origin?: string;
    readonly now?: number;
}

async function send(env: Bindings, method: string, path: string, options: Options = {}) {
    const {secret, body, origin, now = noon} = options;
    const headers = new Headers();
    if (secret !== undefined) {
        headers.set("Authorization", `Bearer ${secret}`);
    }
    if (origin !== undefined) {
        headers.set("Origin", origin);
    }
    const request = new Request(`https://worker.test${path}`, {
        method,
        headers,
        ...(body !== undefined && {body: typeof body === "string" ? body : JSON.stringify(body)}),
    });
    const response = await handle(request, env, now);
    const text = await response.text();
    return {status: response.status, headers: response.headers, json: text === "" ? undefined : JSON.parse(text)};
}

async function join(env: Bindings, name = "Khyber"): Promise<{id: string; secret: string}> {
    return (await send(env, "POST", "/players", {body: {name}})).json;
}

test("a player joins, wins, and leaves", async () => {
    const env = makeEnv();
    const {id, secret} = await join(env);
    const first = await send(env, "POST", `/days/${day}/result`, {secret, body: win});
    const stored = {result: "won", numMoves: win.moves.length, time: win.time, streak: 1};
    expect([first.status, first.json]).toEqual([201, stored]);
    // Sending it again is safe, even once the day has closed.
    const again = await send(env, "POST", `/days/${day}/result`, {secret, body: win, now: noon + 1e9});
    expect([again.status, again.json]).toEqual([200, stored]);
    const {json} = await send(env, "GET", `/days/${day}`, {secret});
    expect(json).toMatchObject({day, won: 1, allTimeWon: 1, ranking: [{rank: 1, id}], you: {id, rank: 1}});
    expect((await send(env, "GET", `/days/${day}`)).json).toMatchObject({ranking: [{id}], you: null});
    const me = await send(env, "GET", `/players/me?day=${day}`, {secret});
    expect(me.json).toMatchObject({id, name: "Khyber", number: 1, won: 1, currentStreak: 1});
    expect((await send(env, "PATCH", "/players/me", {secret, body: {name: "New"}})).json).toMatchObject({name: "New"});
    expect((await send(env, "DELETE", "/players/me", {secret})).status).toBe(204);
    expect((await send(env, "GET", `/days/${day}`)).json).toMatchObject({won: 0, allTimeWon: 0, ranking: []});
    expect((await send(env, "GET", `/days/${day}`, {secret})).json.error.code).toBe("unknownSecret");
});

test("the database never has the secret", async () => {
    const env = makeEnv();
    const {secret} = await join(env);
    expect(secret.length).toBeGreaterThanOrEqual(22);
    const rows = env.DB.sqlite.query("SELECT * FROM players").all();
    expect(rows.length).toBe(1);
    expect(JSON.stringify(rows)).not.toContain(secret);
});

test("errors have a status and a code", async () => {
    const env = makeEnv();
    const {secret} = await join(env);
    const result = `/days/${day}/result`;
    const cases: readonly [string, string, Options, number, string][] = [
        ["GET", "/nothing", {}, 404, "notFound"],
        ["PUT", "/players", {}, 405, "methodNotAllowed"],
        ["GET", "/days/2026-02-30", {}, 400, "invalidDay"],
        ["GET", "/players/me", {secret}, 400, "invalidDay"],
        ["POST", "/players", {body: "{"}, 400, "invalidJson"],
        ["POST", "/players", {}, 400, "invalidJson"],
        ["POST", "/players", {body: {name: " "}}, 400, "invalidName"],
        ["POST", "/players", {body: {name: "a".repeat(600 * 1024)}}, 413, "bodyTooLarge"],
        ["POST", result, {body: win}, 401, "missingSecret"],
        ["POST", result, {secret: "wrong", body: win}, 401, "unknownSecret"],
        ["POST", result, {secret, body: win, now: noon + 1e9}, 409, "dayNotOpen"],
        ["POST", result, {secret, body: {...win, time: -1}}, 400, "invalidResult"],
        ["POST", result, {secret, body: {...win, moves: []}}, 422, "wrongResult"],
        ["GET", `/days/${day}`, {origin: "https://example.com"}, 403, "forbiddenOrigin"],
    ];
    for (const [method, path, options, status, code] of cases) {
        const response = await send(env, method, path, options);
        expect([response.status, response.json.error.code]).toEqual([status, code]);
    }
    expect((await send(env, "GET", `/days/${day}`)).json).toMatchObject({won: 0, gaveUp: 0});
});

test("limits how often players join", async () => {
    const {status, json} = await send(makeEnv(false), "POST", "/players", {body: {name: "a"}});
    expect([status, json.error.code]).toEqual([429, "tooManyRequests"]);
});

test("only the game's own sites can use it from a browser", async () => {
    const env = makeEnv();
    const allowed = async (origin: string) =>
        (await send(env, "OPTIONS", "/players", {origin})).headers.get("Access-Control-Allow-Origin") === origin;
    expect(await allowed("https://kkysen.github.io")).toBe(true);
    expect(await allowed("http://localhost:5173")).toBe(true);
    expect(await allowed("https://localhost.example.com")).toBe(false);
    expect(await allowed("http://localhost:5173.example.com")).toBe(false);
    expect(await allowed("https://kkysen.github.io.example.com")).toBe(false);
});

test("joining is limited by address, and for IPv6 by its first half", () => {
    expect(networkOf("203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2");
    expect(networkOf("2001:db8:1:2::9")).toBe("2001:db8:1:2");
    expect(networkOf("2001:db8::9")).toBe("2001:db8:0:0");
    expect(networkOf("::1")).toBe("0:0:0:0");
});
