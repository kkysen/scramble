import {addAllToHistory, type FinishedGame, parseFinishedGame} from "./history";
import {packGame, unpackGame} from "./historyPacking";
import {isObject} from "./savedGame";

/** A file of past games that people can read too, with one on each line. */
export function exportGames(games: readonly FinishedGame[]): string {
    const lines = games.map(game => JSON.stringify({...game, endedAt: new Date(game.endedAt).toISOString()}));
    return `{"games": [\n${lines.join(",\n")}\n]}\n`;
}

/** The games in an exported file, and how many of them can't be read, or nothing if it isn't such a file. */
export function parseExport(text: string): {games: FinishedGame[]; numUnread: number} | undefined {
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
    return {games, numUnread: values.length - games.length};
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

/** Add the games of an exported file that aren't here yet. */
export function importGames(text: string): Imported {
    const file = parseExport(text);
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
    ]
        .filter(Boolean)
        .join(" ");
    return numAdded > 0 ? {games, message} : {message};
}
