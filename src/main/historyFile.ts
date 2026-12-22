import {addAllToHistory, type FinishedGame, parseFinishedGame} from "./history";
import {packGame, unpackGame} from "./historyPacking";
import {loadPlayer, type OwnPlayer, parsePlayer, savePlayer} from "./leaderboard";
import {isObject} from "./savedGame";

/**
 * The text of a file of past games that people can read too, with one on each line.
 * With the leaderboard's `player`, whoever has the file can play as them.
 */
export function exportGames(games: readonly FinishedGame[], player?: OwnPlayer): string {
    const lines = games.map(game => JSON.stringify({...game, endedAt: new Date(game.endedAt).toISOString()}));
    const playerLine = player ? `"player": ${JSON.stringify(player)},\n` : "";
    return `{${playerLine}"games": [\n${lines.join(",\n")}\n]}\n`;
}

/** An exported file is compressed, since a game is mostly the same text as the others. */
export async function compress(text: string): Promise<Blob> {
    const compressed = new Response(text).body?.pipeThrough(new CompressionStream("gzip"));
    return new Blob([await new Response(compressed).arrayBuffer()], {type: "application/gzip"});
}

/** The text of a file, whether or not it's compressed, or nothing if it's broken. */
export async function readText(file: Blob): Promise<string | undefined> {
    const bytes = await file.arrayBuffer();
    const [first, second] = new Uint8Array(bytes);
    // Some browsers decompress a download, and older versions of the app didn't compress it.
    if (first !== 0x1f || second !== 0x8b) {
        return new TextDecoder().decode(bytes);
    }
    try {
        return await new Response(new Response(bytes).body?.pipeThrough(new DecompressionStream("gzip"))).text();
    } catch (e) {
        console.warn(e);
        return undefined;
    }
}

/** The games in an exported file, and how many of them can't be read, or nothing if it isn't such a file. */
export function parseExport(text: string): {games: FinishedGame[]; numUnread: number; player?: OwnPlayer} | undefined {
    let file: unknown;
    try {
        file = JSON.parse(text);
    } catch {
        return undefined;
    }
    if (!isObject(file) || !Array.isArray(file["games"])) {
        return undefined;
    }
    const values: readonly unknown[] = file["games"];
    const games = values.map(parseExportedGame).filter(game => game !== undefined);
    const player = parsePlayer(file["player"]);
    return {games, numUnread: values.length - games.length, ...(player && {player})};
}

function parseExportedGame(value: unknown): FinishedGame | undefined {
    if (!isObject(value) || typeof value["endedAt"] !== "string") {
        return undefined;
    }
    const game = parseFinishedGame({...value, endedAt: Date.parse(value["endedAt"])});
    // The file can have been edited, so check that it can be saved, e.g. that no letter is a separator.
    return game && parseFinishedGame(unpackGame(game.lexicon, packGame(game)));
}

export interface Imported {
    /** Every game, now with those of the file, or nothing if none were added. */
    readonly games?: readonly FinishedGame[];
    /** What happened, to tell the player. */
    readonly message: string;
}

/** Go on as the leaderboard's player of the file, unless this browser already has another. Returns what to say. */
function importPlayer(player: OwnPlayer | undefined): string | undefined {
    const current = loadPlayer();
    if (!player || current?.id === player.id) {
        return undefined;
    }
    if (current) {
        return "This browser is already on the leaderboard as someone else, so it stays that way.";
    }
    return savePlayer(player) ? "You're on the leaderboard here too." : undefined;
}

/** Add the games of an exported file that aren't here yet. */
export async function importGames(exported: Blob): Promise<Imported> {
    const text = await readText(exported);
    const file = text === undefined ? undefined : parseExport(text);
    if (!file) {
        return {message: "That isn't a file of exported games."};
    }
    const added = addAllToHistory(file.games);
    if (!added) {
        return {message: "Your browser has no room for these games."};
    }
    const {games, numAdded} = added;
    const numKnown = file.games.length - numAdded;
    const message = [
        `Added ${numAdded} ${numAdded === 1 ? "game" : "games"}.`,
        numKnown > 0 && `${numKnown} ${numKnown === 1 ? "was" : "were"} already here.`,
        file.numUnread > 0 && `${file.numUnread} couldn't be read.`,
        importPlayer(file.player),
    ]
        .filter(Boolean)
        .join(" ");
    return numAdded > 0 ? {games, message} : {message};
}
