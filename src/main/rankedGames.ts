import {loadPlayer, request} from "./leaderboard";
import type {Lexicon} from "./lexicon";
import {isBoard, isCount, isObject} from "./savedGame";
import {type BoardKind, type DealtGame, minRankedSize} from "./standings";
import {loadSaved, trySave} from "./storage";

const key = "scramble.games.saved";

/** The games of one kind that the leaderboard has dealt to this player. */
interface Dealt {
    /** The number of the last one begun here. */
    readonly begun: number;
    /** The ones to play next. */
    readonly games: readonly DealtGame[];
}

const nothingDealt: Dealt = {begun: 0, games: []};

function parseGame(value: unknown): DealtGame | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const {number, seed, solution} = value;
    return isCount(number) && typeof seed === "string" && isBoard(solution) ? {number, seed, solution} : undefined;
}

function parseGames(value: unknown): readonly DealtGame[] {
    return Array.isArray(value) ? value.map(parseGame).filter(game => game !== undefined) : [];
}

function kindKey({lexicon, size}: BoardKind): string {
    return `${size} ${lexicon}`;
}

/** Everything saved, unless it's another player's. */
function loadKinds(playerId: string): {readonly [kind: string]: unknown} {
    const saved = loadSaved(key);
    return isObject(saved) && saved["player"] === playerId && isObject(saved["kinds"]) ? saved["kinds"] : {};
}

function loadDealt(playerId: string, kind: BoardKind): Dealt {
    const dealt = loadKinds(playerId)[kindKey(kind)];
    return isObject(dealt) && isCount(dealt["begun"])
        ? {begun: dealt["begun"], games: parseGames(dealt["games"])}
        : nothingDealt;
}

function saveDealt(playerId: string, kind: BoardKind, dealt: Dealt) {
    trySave(key, {player: playerId, kinds: {...loadKinds(playerId), [kindKey(kind)]: dealt}});
}

/** The next game that counts for the leaderboard, if the player has joined and any are left. It isn't begun yet. */
export function nextRanked(lexicon: Lexicon, size: number): DealtGame | undefined {
    const player = loadPlayer();
    if (!player) {
        return undefined;
    }
    const {begun, games} = loadDealt(player.id, {lexicon: lexicon.name, size});
    return games.find(
        ({number, solution}) =>
            // The leaderboard's lexicon can be another version.
            number > begun && solution.length === size && solution.every(word => lexicon.checkWord(word)),
    );
}

/**
 * Tell the leaderboard that the game with this number was begun, or 0 for none, and get the next ones.
 * It never throws: without any, the next games just don't count.
 */
export async function beginRanked(kind: BoardKind, number: number): Promise<void> {
    const player = loadPlayer();
    if (!player || kind.size < minRankedSize) {
        return;
    }
    const last = loadDealt(player.id, kind);
    const begun = Math.max(last.begun, number);
    saveDealt(player.id, kind, {begun, games: last.games.filter(game => game.number > begun)});
    try {
        const answer = await request("POST", "/games", player.secret, {...kind, begun});
        const games = parseGames(isObject(answer) ? answer["games"] : undefined);
        // Another can have begun in the meantime.
        const now = loadDealt(player.id, kind);
        saveDealt(player.id, kind, {...now, games: games.filter(game => game.number > now.begun)});
    } catch (e) {
        console.warn(e);
    }
}
