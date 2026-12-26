import {closeDom, serveApi, serveLexicon} from "./testDom";
import {afterAll, afterEach, beforeEach, expect, mock, setSystemTime, spyOn, test} from "bun:test";
import {readFileSync} from "node:fs";
import {act} from "react";
import {createRoot, type Root} from "react-dom/client";
import {type Bindings, handle} from "../../worker/api";
import {testAssets} from "../../worker/testAssets";
import {TestDatabase} from "../../worker/testDatabase";
import {winningMoves, winningMovesOf} from "../../worker/testMoves";
import type {Move} from "./submission";
import {parseGame} from "./savedGame";
import {exportGames, importGames} from "./historyFile";
import {keepResult, loadPlayer, sendResults} from "./leaderboard";
import {Scramble} from "./scramble";

// These run the real Worker on a real database, so its lexicon has to be the real one too.
const lexicon = readFileSync(new URL("../../lexicons/English.txt", import.meta.url), "utf8");

const day = "2026-12-22";
const allow = {limit: async () => ({success: true})};
let db: TestDatabase;
let isOnline = true;
let requests: string[] = [];
let root: Root | undefined;

function env(): Bindings {
    return {DB: db, JOIN_LIMIT: allow, SUBMIT_LIMIT: allow, GAME_LIMIT: allow, REPORT_LIMIT: allow, ASSETS: testAssets};
}

async function open() {
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    const newRoot = createRoot(container);
    root = newRoot;
    await act(async () => newRoot.render(<Scramble />));
}

async function close() {
    await act(async () => root?.unmount());
    root = undefined;
}

function button(name: string): HTMLButtonElement {
    const found = [...document.querySelectorAll("button")].find(e => e.textContent === name);
    if (!found) {
        throw new Error(`there is no button ${name}`);
    }
    return found;
}

/** Click, and wait for the requests that follow. */
async function click(element: HTMLElement) {
    await act(async () => {
        element.click();
        await Bun.sleep(20);
    });
}

async function win(moves: readonly Move[] = winningMoves(day)) {
    const tile = ({row, column}: {row: number; column: number}) => {
        const found = document.querySelectorAll<HTMLElement>(".board .letter")[(row * (row + 1)) / 2 + column];
        if (!found) {
            throw new Error("there is no such letter");
        }
        return found;
    };
    for (const move of moves) {
        if (typeof move !== "string") {
            await act(async () => tile(move[0]).click());
            await click(tile(move[1]));
        }
    }
    expect(document.querySelector(".status")?.textContent).toStartWith("You won");
}

async function enterName(name: string, label: string) {
    const input = document.querySelector<HTMLInputElement>(".name input");
    if (!input) {
        throw new Error("there is nowhere to type a name");
    }
    input.value = name;
    await click(button(label));
}

const dialog = () => document.querySelector(".leaderboard")?.textContent ?? "";
const rows = () => [...document.querySelectorAll(".leaderboard tbody tr")].map(e => e.textContent);

beforeEach(() => {
    db = new TestDatabase();
    isOnline = true;
    requests = [];
    localStorage.clear();
    setSystemTime(new Date(2026, 11, 22, 12));
    serveLexicon("English", lexicon.split("\n"));
    serveApi("https://scramble.khyber-sen.workers.dev", async request => {
        requests.push(`${request.method} ${new URL(request.url).pathname}`);
        if (!isOnline) {
            throw new TypeError("offline");
        }
        return handle(request, env(), Date.now());
    });
    spyOn(console, "log").mockImplementation(() => {});
    spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(async () => {
    await close();
    mock.restore();
    setSystemTime();
});

afterAll(closeDom);

test("nothing is sent until the player joins, and then today's win is ranked", async () => {
    await open();
    await win();
    expect(requests).toEqual([]);
    await click(button("Leaderboard"));
    expect(dialog()).toContain("No one on the leaderboard has solved it yet.");
    expect(requests).toEqual([`GET /days/${day}`]);

    await enterName("Khyber", "Join");
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toStartWith("1Khyber (you)");
    expect(dialog()).toContain("Solved by 1 of 1 player on the leaderboard");
    expect(dialog()).toContain("You've solved 1 of 1 daily puzzles here");
    expect(dialog()).toContain("Streak: 1 day");

    await enterNewName("khyber");
    expect(rows()[0]).toStartWith("1khyber (you)");

    await click(button("Leave"));
    expect(loadPlayer()).toBeDefined();
    await click(button("Delete My Results"));
    expect(loadPlayer()).toBeUndefined();
    expect(rows()).toEqual([]);
    expect(button("Join")).toBeDefined();
});

const isAsked = () => document.querySelector(".join") !== null;

test("a win asks to join, and joining from there ranks it", async () => {
    await open();
    expect(isAsked()).toBeFalse();
    await win();
    expect(requests).toEqual([]);
    await click(button("Join the Leaderboard"));
    const opened = () => document.querySelector("dialog[open]");
    // Asked to join, it starts with how to.
    expect(opened()?.querySelector("h2 + p")?.textContent).toStartWith("Join to be ranked.");
    await enterName("Khyber", "Join");
    expect(isAsked()).toBeFalse();
    expect(opened()?.querySelector("tbody tr")?.textContent).toStartWith("1Khyber (you)");
});

test("a win after a reset is ranked with all of its moves", async () => {
    await open();
    await click(button("Leaderboard"));
    await enterName("Khyber", "Join");
    await click(button("Close"));
    await click(button("Shuffle"));
    await click(button("Reset"));
    await win();
    await click(button("Leaderboard"));
    const cells = [...document.querySelectorAll(".leaderboard tbody td")].map(e => e.textContent);
    expect(cells[2]).toBe(`${winningMoves(day).length + 1}`);
});

test("saying no to joining is remembered, and giving up doesn't ask", async () => {
    await open();
    await click(button("Free Play"));
    await click(button("Give Up"));
    expect(isAsked()).toBeFalse();
    await click(button("Daily"));
    await win();
    await click(button("No Thanks"));
    expect(isAsked()).toBeFalse();
    await close();
    await open();
    expect(document.querySelector(".status")?.textContent).toStartWith("You won");
    expect(isAsked()).toBeFalse();
    expect(requests).toEqual([]);
});

test("leaving doesn't ask to join again", async () => {
    await open();
    await click(button("Leaderboard"));
    await enterName("Khyber", "Join");
    await win();
    expect(isAsked()).toBeFalse();
    await click(button("Leave"));
    await click(button("Delete My Results"));
    expect(loadPlayer()).toBeUndefined();
    expect(isAsked()).toBeFalse();
});

async function enterNewName(name: string) {
    await click(button("Change Name"));
    await enterName(name, "Save");
}

test("a result that couldn't be sent is sent the next time", async () => {
    await open();
    await click(button("Leaderboard"));
    await enterName("Khyber", "Join");
    await click(button("Close"));
    isOnline = false;
    await win();
    await click(button("Leaderboard"));
    expect(dialog()).toContain("The leaderboard can't be reached right now.");
    // It doesn't keep trying by itself.
    const {length} = requests;
    await act(async () => Bun.sleep(30));
    expect(requests).toHaveLength(length);

    isOnline = true;
    await close();
    await open();
    await click(button("Leaderboard"));
    expect(rows()[0]).toStartWith("1Khyber (you)");
    expect(localStorage.getItem("scramble.results.saved")).toBe("[]");
});

test("giving up is counted, but not ranked", async () => {
    await open();
    await click(button("Leaderboard"));
    await enterName("Khyber", "Join");
    await click(button("Give Up"));
    await click(button("Close"));
    await click(button("Leaderboard"));
    expect(rows()).toEqual([]);
    expect(dialog()).toContain("Solved by 0 of 1 player on the leaderboard");
    expect(dialog()).toContain("You gave up in 0 moves");
});

test("a result that the leaderboard refuses isn't kept forever", async () => {
    await open();
    await click(button("Leaderboard"));
    await enterName("Khyber", "Join");
    keepResult({day}, {result: "won", time: 5, moves: []});
    await sendResults();
    expect(localStorage.getItem("scramble.results.saved")).toBe("[]");
});

test("the player moves to another device with the exported games, but doesn't replace another", async () => {
    await open();
    await click(button("Leaderboard"));
    await enterName("Khyber", "Join");
    const player = loadPlayer();
    const file = new Blob([exportGames([], player)]);
    expect(exportGames([])).not.toContain("secret");
    localStorage.clear();
    expect((await importGames(file)).message).toContain("You're on the leaderboard here too.");
    expect(loadPlayer()).toEqual(player);

    await close();
    localStorage.clear();
    await open();
    await click(button("Leaderboard"));
    await enterName("Khyber", "Join");
    const second = loadPlayer();
    expect(second?.number).toBe(2);
    expect((await importGames(file)).message).toContain("already on the leaderboard as someone else");
    expect(loadPlayer()).toEqual(second);
});

/** The saved game of free play. */
function freeGame() {
    const game = parseGame(JSON.parse(localStorage.getItem("scramble.game.saved") ?? "{}").game);
    if (!game) {
        throw new Error("no game is saved");
    }
    return game;
}

test("free play counts from the next new game after joining", async () => {
    await open();
    await click(button("Free Play"));
    await click(button("Leaderboard"));
    expect(dialog()).toContain("No one is ranked yet.");
    await enterName("Khyber", "Join");
    expect(dialog()).toContain("The game you're playing now doesn't count here");
    await click(button("Close"));

    await click(button("New Game"));
    const {solution, ranked} = freeGame();
    expect(ranked?.number).toBe(1);
    await win(winningMovesOf({number: 1, seed: "", solution, ...ranked}));
    await click(button("Leaderboard"));
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toStartWith("1Khyber (you)");
    expect(dialog()).toContain("1 player has solved 1 of 1 games");
    expect(dialog()).not.toContain("doesn't count here");
    const order = [...document.querySelectorAll<HTMLSelectElement>(".leaderboard select")].at(-1);
    await act(async () => {
        if (order) {
            order.value = "winRate";
            order.dispatchEvent(new Event("change", {bubbles: true}));
        }
        await Bun.sleep(20);
    });
    expect(dialog()).toContain("You've solved 1 of 1. Play 5 to be ranked.");
});

test("free play goes on offline, and its results are sent later", async () => {
    await open();
    await click(button("Free Play"));
    await click(button("Leaderboard"));
    await enterName("Khyber", "Join");
    await click(button("Close"));
    isOnline = false;
    const numbers: (number | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
        await click(button("New Game"));
        numbers.push(freeGame().ranked?.number);
        await click(button("Give Up"));
    }
    // The games dealt ahead of time run out.
    expect(numbers).toEqual([1, 2, 3, undefined]);
    isOnline = true;
    await click(button("Leaderboard"));
    expect(dialog()).toContain("1 player has solved 0 of 3 games");
});

test("the daily puzzle has an all-time leaderboard, and any past day's", async () => {
    await open();
    await click(button("Leaderboard"));
    await enterName("Khyber", "Join");
    await click(button("Close"));
    await win();
    await click(button("Leaderboard"));
    const input = document.querySelector<HTMLInputElement>('.leaderboard input[type="date"]');
    expect(input?.value).toBe(day);
    await click(button("‹"));
    expect(input?.value).toBe("2026-12-21");
    expect(requests.at(-1)).toStartWith("GET /");
    expect(requests).toContain("GET /days/2026-12-21");
    await click(button("All Time"));
    expect(rows()[0]).toStartWith("1Khyber (you)");
    expect(dialog()).toContain("1 player has solved 1 of 1 daily puzzles");
});

test("words on the board can be reported without joining, whether or not they're in the lexicon", async () => {
    await open();
    await click(button("Give Up"));
    await click(button("Words"));
    const inputs = () => [...document.querySelectorAll<HTMLInputElement>(".report input")];
    const message = () => document.querySelector(".report p")?.textContent;
    const last = (selector: string) => [...document.querySelectorAll<HTMLElement>(`.word-list ${selector}`)].at(-1);
    async function reportLast(): Promise<string> {
        const word = last(".listed-word")?.textContent ?? "";
        await click(last("button") ?? document.body);
        expect(inputs().map(input => input.value)).toEqual([word, ""]);
        expect(document.activeElement).toBe(inputs()[1] ?? null);
        return word;
    }
    const real = await reportLast();
    expect(message()).toBe(`${real} is in the lexicon.`);
    isOnline = false;
    await click(button("Report as Not a Word"));
    expect(message()).toBe("The report couldn't be sent. Try again later.");
    expect(inputs()[0]?.value).toBe(real);
    isOnline = true;
    await click(button("Report as Not a Word"));
    expect(message()).toBe(`Thanks for reporting ${real}!`);
    expect(inputs()[0]?.value).toBe("");
    await click(button("Close"));

    // The next one is from an unfinished board, so its last row isn't a word.
    await close();
    localStorage.clear();
    await open();
    await click(button("Words"));
    const scrambled = await reportLast();
    expect(message()).toBe(`${scrambled} isn't in the lexicon.`);
    await click(button("Suggest as a Word"));
    expect(db.sqlite.query("SELECT lexicon, word, in_lexicon, note FROM word_reports").all()).toEqual([
        {lexicon: "English", word: real.toLowerCase(), in_lexicon: 1, note: ""},
        {lexicon: "English", word: scrambled.toLowerCase(), in_lexicon: 0, note: ""},
    ]);
});
