import {isDay} from "../src/main/day";
import {ApiError} from "./apiError";
import {isOpen} from "./dailyWindow";
import {parseName} from "./names";
import {checkSubmission, parseSubmission} from "./replay";
import {hashSecret, makeSecret} from "./secret";
import {
    addPlayer,
    addResult,
    type Database,
    deletePlayer,
    findPlayer,
    findResult,
    type KnownPlayer,
    playerStats,
    readLeaderboard,
    renamePlayer,
} from "./store";

export interface RateLimiter {
    limit(options: {key: string}): Promise<{success: boolean}>;
}

export interface Bindings {
    readonly DB: Database;
    readonly JOIN_LIMIT: RateLimiter;
    readonly SUBMIT_LIMIT: RateLimiter;
}

interface Context {
    readonly request: Request;
    readonly url: URL;
    readonly env: Bindings;
    readonly now: number;
}

/** Enough for the most moves allowed. */
const maxBodyBytes = 512 * 1024;

function isAllowedOrigin(origin: string): boolean {
    return origin === "https://kkysen.github.io" || /^http:\/\/localhost(:\d+)?$/.test(origin);
}

async function checkLimit(limiter: RateLimiter, key: string) {
    const {success} = await limiter.limit({key});
    if (!success) {
        throw new ApiError(429, "tooManyRequests", "too many requests: try again in a minute");
    }
}

/** What to limit joining by: an IPv4 address, or the first half of an IPv6 one, since one home has all of the rest. */
export function networkOf(address: string): string {
    if (!address.includes(":")) {
        return address;
    }
    const [start = "", end] = address.split("::");
    const groups = start === "" ? [] : start.split(":");
    if (end !== undefined) {
        // `::` stands for as many zeros as are missing.
        const last = end === "" ? [] : end.split(":");
        groups.push(...Array.from({length: Math.max(0, 8 - groups.length - last.length)}, () => "0"), ...last);
    }
    return groups.slice(0, 4).join(":");
}

async function readBody(request: Request): Promise<unknown> {
    const decoder = new TextDecoder();
    const reader = request.body?.getReader();
    let text = "";
    let numBytes = 0;
    // Count while reading, since the length that the client claims can be wrong.
    for (let chunk = await reader?.read(); chunk?.value; chunk = await reader?.read()) {
        numBytes += chunk.value.byteLength;
        if (numBytes > maxBodyBytes) {
            await reader?.cancel();
            throw new ApiError(413, "bodyTooLarge", `the body can have at most ${maxBodyBytes} bytes`);
        }
        text += decoder.decode(chunk.value, {stream: true});
    }
    try {
        return JSON.parse(text + decoder.decode());
    } catch {
        throw new ApiError(400, "invalidJson", "the body isn't JSON");
    }
}

async function readName(request: Request): Promise<string> {
    const body = await readBody(request);
    return parseName(typeof body === "object" && body !== null && "name" in body ? body.name : undefined);
}

function parseDay(day: string | null | undefined): string {
    if (!isDay(day)) {
        throw new ApiError(400, "invalidDay", "the day must be like 2026-12-22");
    }
    return day;
}

function unknownSecret(): ApiError {
    return new ApiError(401, "unknownSecret", "no player has this secret");
}

/** The player that the secret belongs to, or nothing if there is no secret. */
async function optionalPlayer({request, env}: Context): Promise<KnownPlayer | undefined> {
    const authorization = request.headers.get("Authorization");
    if (authorization === null) {
        return undefined;
    }
    const secret = /^Bearer ([\w-]+)$/i.exec(authorization)?.[1];
    const player = secret === undefined ? null : await findPlayer(env.DB, await hashSecret(secret));
    if (!player) {
        throw unknownSecret();
    }
    return player;
}

async function requirePlayer(context: Context): Promise<KnownPlayer> {
    const player = await optionalPlayer(context);
    if (!player) {
        throw new ApiError(401, "missingSecret", "this needs the player's secret");
    }
    return player;
}

async function join({request, env}: Context): Promise<Response> {
    // Only the rate limiter gets the address. It's never stored or logged.
    await checkLimit(env.JOIN_LIMIT, networkOf(request.headers.get("CF-Connecting-IP") ?? ""));
    const name = await readName(request);
    const secret = makeSecret();
    const player = await addPlayer(env.DB, crypto.randomUUID(), await hashSecret(secret), name);
    return Response.json({...player, secret}, {status: 201});
}

async function readMe(context: Context): Promise<Response> {
    const day = parseDay(context.url.searchParams.get("day"));
    const player = await requirePlayer(context);
    const {id, name, number} = player;
    return Response.json({id, name, number, ...(await playerStats(context.env.DB, player, day))});
}

async function rename(context: Context): Promise<Response> {
    const player = await requirePlayer(context);
    await checkLimit(context.env.SUBMIT_LIMIT, player.id);
    const renamed = await renamePlayer(context.env.DB, player, await readName(context.request));
    if (!renamed) {
        throw unknownSecret();
    }
    return Response.json(renamed);
}

async function deleteMe(context: Context): Promise<Response> {
    await deletePlayer(context.env.DB, await requirePlayer(context));
    return new Response(null, {status: 204});
}

async function submit(context: Context, day: string): Promise<Response> {
    const {request, env, now} = context;
    const player = await requirePlayer(context);
    await checkLimit(env.SUBMIT_LIMIT, player.id);
    // Even after the day closes, so that the client can always find out what counted.
    const earlier = await findResult(env.DB, player, day);
    if (earlier) {
        return Response.json(earlier);
    }
    if (!isOpen(day, now)) {
        throw new ApiError(409, "dayNotOpen", `results for ${day} aren't accepted now`);
    }
    const outcome = checkSubmission(day, parseSubmission(await readBody(request)));
    const added = await addResult(env.DB, player, day, outcome);
    if (!added) {
        throw unknownSecret();
    }
    return Response.json(added.stored, {status: added.isNew ? 201 : 200});
}

async function readDay(context: Context, day: string): Promise<Response> {
    return Response.json({day, ...(await readLeaderboard(context.env.DB, day, await optionalPlayer(context)))});
}

type Handler = (context: Context) => Promise<Response>;

/** What each method does at a path, or nothing if there's no such path. */
function routesOf(path: string): Readonly<Record<string, Handler>> | undefined {
    if (path === "/players") {
        return {POST: join};
    }
    if (path === "/players/me") {
        return {GET: readMe, PATCH: rename, DELETE: deleteMe};
    }
    const [, day, result] = /^\/days\/([^/]+)(\/result)?$/.exec(path) ?? [];
    if (day === undefined) {
        return undefined;
    }
    return result === undefined
        ? {GET: context => readDay(context, parseDay(day))}
        : {POST: context => submit(context, parseDay(day))};
}

function route(context: Context): Promise<Response> {
    const {request, url} = context;
    const routes = routesOf(url.pathname);
    if (!routes) {
        throw new ApiError(404, "notFound", "there is nothing here");
    }
    const handler = Object.hasOwn(routes, request.method) ? routes[request.method] : undefined;
    if (!handler) {
        throw new ApiError(405, "methodNotAllowed", `use ${Object.keys(routes).join(" or ")}`);
    }
    return handler(context);
}

function errorResponse(error: unknown): Response {
    if (error instanceof ApiError) {
        const {status, code, message} = error;
        return Response.json({error: {code, message}}, {status});
    }
    console.error(error);
    return Response.json({error: {code: "internal", message: "something went wrong"}}, {status: 500});
}

/** Answer a request at the time `now`. */
export async function handle(request: Request, env: Bindings, now: number): Promise<Response> {
    const origin = request.headers.get("Origin");
    const isAllowed = origin === null || isAllowedOrigin(origin);
    let response: Response;
    try {
        if (!isAllowed) {
            throw new ApiError(403, "forbiddenOrigin", "this site can't use the leaderboard");
        }
        response =
            request.method === "OPTIONS"
                ? new Response(null, {status: 204})
                : await route({request, url: new URL(request.url), env, now});
    } catch (error) {
        response = errorResponse(error);
    }
    const {headers} = response;
    headers.set("Cache-Control", "no-store");
    headers.set("Vary", "Origin");
    if (origin !== null && isAllowed) {
        headers.set("Access-Control-Allow-Origin", origin);
        if (request.method === "OPTIONS") {
            headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE");
            headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
            headers.set("Access-Control-Max-Age", "86400");
        }
    }
    return response;
}
