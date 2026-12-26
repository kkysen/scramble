import type {Standing, Standings} from "../../worker/standings";
import type {Leaderboard, Player, PlayerStats} from "../../worker/store";
import {isDay} from "./day";
import {isCount, isObject} from "./savedGame";
import type {BoardKind, StandingsOrder} from "./standings";
import {loadSaved, trySave} from "./storage";
import type {Submission} from "./submission";

export type {Leaderboard, Player, PlayerStats, Standing, Standings};

const apiUrl: string = import.meta.env["VITE_LEADERBOARD_URL"] ?? "https://scramble.khyber-sen.workers.dev";

/** This browser's player on the leaderboard. */
export interface OwnPlayer extends Player {
    /** All that proves who they are, so it's only ever sent to the leaderboard, or exported. */
    readonly secret: string;
}

const playerKey = "scramble.player.saved";
const declinedKey = "scramble.join.declined";
const pendingKey = "scramble.results.saved";
/** Results are only accepted for about two days, so there's no use for more. */
const maxPendingDays = 3;
/** Of free play, which don't expire. Only so many are dealt ahead, but for each lexicon and size. */
const maxPendingGames = 100;

export function parsePlayer(value: unknown): OwnPlayer | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const {id, name, number, secret} = value;
    return typeof id === "string" && typeof name === "string" && isCount(number) && typeof secret === "string"
        ? {id, name, number, secret}
        : undefined;
}

export function loadPlayer(): OwnPlayer | undefined {
    return parsePlayer(loadSaved(playerKey));
}

const listeners = new Set<() => void>();

/** Call `listener` whenever what `shouldAskToJoin` returns can have changed. Returns how to stop. */
export function onPlayerChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function playerChanged() {
    listeners.forEach(listener => listener());
}

/** Returns whether it was saved. */
export function savePlayer({id, name, number, secret}: OwnPlayer): boolean {
    const isSaved = trySave(playerKey, {id, name, number, secret});
    playerChanged();
    return isSaved;
}

function forgetPlayer() {
    localStorage.removeItem(playerKey);
    playerChanged();
}

/** Whether they haven't joined, and haven't said that they don't want to. */
export function shouldAskToJoin(): boolean {
    return !loadPlayer() && loadSaved(declinedKey) !== true;
}

/** Never ask them to join again. They still can. */
export function declineToJoin() {
    trySave(declinedKey, true);
    playerChanged();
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

/** Ask the leaderboard, and return what it answers. */
export async function request(method: string, path: string, secret?: string, body?: unknown): Promise<unknown> {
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

/** Which game a result is of: a daily puzzle, or one of free play that the leaderboard dealt. */
export type ResultOf = {readonly day: string} | (BoardKind & {readonly number: number});

type Pending = ResultOf & Submission;

/** Whether it says which game it is of. The leaderboard checks the rest. */
function isPending(value: unknown): value is Pending {
    return (
        isObject(value) &&
        (isDay(value["day"]) ||
            (typeof value["lexicon"] === "string" && isCount(value["size"]) && isCount(value["number"])))
    );
}

function isSame(a: ResultOf, b: ResultOf): boolean {
    return "day" in a
        ? "day" in b && a.day === b.day
        : !("day" in b) && a.lexicon === b.lexicon && a.size === b.size && a.number === b.number;
}

function loadPending(): readonly Pending[] {
    const saved = loadSaved(pendingKey);
    return Array.isArray(saved) ? saved.filter(isPending) : [];
}

/** Keep a result until it's sent, which is only once the player has joined. Only a day's first one counts. */
export function keepResult(of: ResultOf, submission: Submission) {
    const pending = loadPending();
    if (!pending.some(result => isSame(result, of))) {
        const all = [...pending, {...of, ...submission}];
        const days = all.filter(result => "day" in result).slice(-maxPendingDays);
        const games = all.filter(result => !("day" in result)).slice(-maxPendingGames);
        trySave(pendingKey, [...days, ...games]);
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
    for (const pending of loadPending()) {
        try {
            if ("day" in pending) {
                const {day, ...submission} = pending;
                await request("POST", `/days/${day}/result`, player.secret, submission);
            } else {
                await request("POST", "/games/result", player.secret, pending);
            }
        } catch (e) {
            console.warn(e);
            if (canRetry(e)) {
                return;
            }
        }
        // Load them again, since another can have been added in the meantime.
        trySave(
            pendingKey,
            loadPending().filter(result => !isSame(result, pending)),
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
    declineToJoin();
    forgetPlayer();
}

export async function fetchLeaderboard(day: string, player: OwnPlayer | undefined): Promise<Leaderboard> {
    return (await request("GET", `/days/${day}`, player?.secret)) as Leaderboard;
}

export async function fetchStats(day: string, {secret}: OwnPlayer): Promise<PlayerStats> {
    return (await request("GET", `/players/me?day=${day}`, secret)) as PlayerStats;
}

/** The all-time leaderboard of the daily puzzle, or of one kind of free play. */
export async function fetchStandings(
    kind: BoardKind | undefined,
    order: StandingsOrder,
    player: OwnPlayer | undefined,
): Promise<Standings> {
    const query = new URLSearchParams({order, ...(kind && {lexicon: kind.lexicon, size: `${kind.size}`})});
    return (await request("GET", `/standings/${kind ? "free" : "daily"}?${query}`, player?.secret)) as Standings;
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
