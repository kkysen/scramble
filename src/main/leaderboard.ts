import type {Leaderboard, Player, PlayerStats} from "../../worker/store";
import {isDay} from "./day";
import {isCount, isObject} from "./savedGame";
import {trySave} from "./storage";
import type {Submission} from "./submission";

export type {Leaderboard, Player, PlayerStats};

const apiUrl: string = import.meta.env["VITE_LEADERBOARD_URL"] ?? "https://scramble.khyber-sen.workers.dev";

/** This browser's player on the leaderboard. */
export interface OwnPlayer extends Player {
    /** All that proves who they are, so it's only ever sent to the leaderboard, or exported. */
    readonly secret: string;
}

const playerKey = "scramble.player.saved";
const pendingKey = "scramble.results.saved";
/** Results are only accepted for about two days, so there's no use for more. */
const maxPending = 3;

export function parsePlayer(value: unknown): OwnPlayer | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const {id, name, number, secret} = value;
    return typeof id === "string" && typeof name === "string" && isCount(number) && typeof secret === "string"
        ? {id, name, number, secret}
        : undefined;
}

function load(key: string): unknown {
    try {
        return JSON.parse(localStorage.getItem(key) ?? "null");
    } catch (e) {
        console.warn(e);
        return undefined;
    }
}

export function loadPlayer(): OwnPlayer | undefined {
    return parsePlayer(load(playerKey));
}

/** Returns whether it was saved. */
export function savePlayer({id, name, number, secret}: OwnPlayer): boolean {
    return trySave(playerKey, {id, name, number, secret});
}

function forgetPlayer() {
    localStorage.removeItem(playerKey);
}

/** Only the first of several players with the same name has no number. */
export function describePlayer({name, number}: Pick<Player, "name" | "number">): string {
    return number === 1 ? name : `${name} #${number}`;
}

/** The leaderboard refused a request, for the reason `code`. */
export class LeaderboardError extends Error {
    constructor(
        readonly status: number,
        readonly code: string,
        message: string,
    ) {
        super(message);
    }
}

async function request(method: string, path: string, secret?: string, body?: unknown): Promise<unknown> {
    const response = await fetch(`${apiUrl}${path}`, {
        method,
        headers: {
            ...(secret !== undefined && {Authorization: `Bearer ${secret}`}),
            ...(body !== undefined && {"Content-Type": "application/json"}),
        },
        ...(body !== undefined && {body: JSON.stringify(body)}),
    });
    const text = await response.text();
    const answer: unknown = text === "" ? undefined : JSON.parse(text);
    if (response.ok) {
        return answer;
    }
    const error = isObject(answer) && isObject(answer["error"]) ? answer["error"] : {};
    if (error["code"] === "unknownSecret") {
        // The player was deleted from another device.
        forgetPlayer();
    }
    throw new LeaderboardError(response.status, `${error["code"]}`, `${error["message"]}`);
}

interface Pending extends Submission {
    readonly day: string;
}

function loadPending(): readonly Pending[] {
    const saved = load(pendingKey);
    // The leaderboard checks the rest.
    return Array.isArray(saved) ? saved.filter(value => isObject(value) && isDay(value["day"])) : [];
}

/** Keep a result until it's sent, which is only once the player has joined. Only a day's first one counts. */
export function keepResult(day: string, submission: Submission) {
    const pending = loadPending();
    if (!pending.some(result => result.day === day)) {
        trySave(pendingKey, [...pending, {day, ...submission}].slice(-maxPending));
    }
}

/** Whether to try to send it again later, instead of giving up on it. */
function canRetry(error: unknown): boolean {
    return !(error instanceof LeaderboardError) || [401, 429].includes(error.status) || error.status >= 500;
}

async function sendAll() {
    const player = loadPlayer();
    if (!player) {
        return;
    }
    for (const {day, result, time, moves} of loadPending()) {
        try {
            await request("POST", `/days/${day}/result`, player.secret, {result, time, moves});
        } catch (e) {
            console.warn(e);
            if (canRetry(e)) {
                return;
            }
        }
        // Load them again, since another can have been added in the meantime.
        trySave(
            pendingKey,
            loadPending().filter(result => result.day !== day),
        );
    }
}

let sending: Promise<void> = Promise.resolve();

/** Send every result that hasn't been, if the player has joined. It never throws: they're kept for the next time. */
export function sendResults(): Promise<void> {
    // One at a time, so that none are sent twice.
    sending = sending.then(sendAll).catch(e => console.warn(e));
    return sending;
}

// The answers are from our own Worker, whose types these are.

export async function joinLeaderboard(name: string): Promise<OwnPlayer> {
    const player = (await request("POST", "/players", undefined, {name})) as OwnPlayer;
    if (!savePlayer(player)) {
        await request("DELETE", "/players/me", player.secret);
        throw new Error("the player couldn't be saved");
    }
    return player;
}

export async function rename(player: OwnPlayer, name: string): Promise<OwnPlayer> {
    const renamed = {...player, ...((await request("PATCH", "/players/me", player.secret, {name})) as Player)};
    savePlayer(renamed);
    return renamed;
}

/** Delete the player and all their results from the leaderboard. */
export async function leaveLeaderboard({secret}: OwnPlayer) {
    await request("DELETE", "/players/me", secret);
    forgetPlayer();
}

export async function fetchLeaderboard(day: string, player: OwnPlayer | undefined): Promise<Leaderboard> {
    return (await request("GET", `/days/${day}`, player?.secret)) as Leaderboard;
}

export async function fetchStats(day: string, {secret}: OwnPlayer): Promise<PlayerStats> {
    return (await request("GET", `/players/me?day=${day}`, secret)) as PlayerStats;
}

/** What to tell the player about a request that failed. */
export function describeError(error: unknown): string {
    console.warn(error);
    if (error instanceof LeaderboardError) {
        switch (error.code) {
            case "invalidName":
                return "Names have 1 to 20 characters, all of which can be seen.";
            case "tooManyRequests":
                return "The leaderboard is busy. Try again in a minute.";
            case "unknownSecret":
                return "You're no longer on the leaderboard. You can join again.";
        }
    }
    return "The leaderboard can't be reached right now.";
}
