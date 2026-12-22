import {closeDom, serveApi, serveLexicon} from "./testDom";
import {afterAll, afterEach, beforeEach, expect, mock, setSystemTime, spyOn, test} from "bun:test";
import {readFileSync} from "node:fs";
import {act} from "react";
import {createRoot, type Root} from "react-dom/client";
import {type Bindings, handle} from "../../worker/api";
import {TestDatabase} from "../../worker/testDatabase";
import {winningMoves} from "../../worker/testMoves";
import {exportGames, importGames} from "./historyFile";
import {keepResult, loadPlayer, sendResults} from "./leaderboard";
import {Scramble} from "./scramble";

// These run the real Worker on a real database, so its lexicon has to be the real one too.
const lexicon = readFileSync(new URL("../../public/lexicons/American English.txt", import.meta.url), "utf8");

const day = "2026-12-22";
const allow = {limit: async () => ({success: true})};
let db: TestDatabase;
let isOnline = true;
let requests: string[] = [];
let root: Root | undefined;

function env(): Bindings {
    return {DB: db, JOIN_LIMIT: allow, SUBMIT_LIMIT: allow};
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

async function win() {
    const tile = ({row, column}: {row: number; column: number}) => {
        const found = document.querySelectorAll<HTMLElement>(".board .letter")[(row * (row + 1)) / 2 + column];
        if (!found) {
            throw new Error("there is no such letter");
        }
        return found;
    };
    for (const move of winningMoves(day)) {
        if (move !== "shuffle") {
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
    serveLexicon("American English", lexicon.split("\n"));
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
    keepResult(day, {result: "won", time: 5, moves: []});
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
