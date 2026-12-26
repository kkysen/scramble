import {closeDom, serveLexicon} from "./testDom";
import {afterAll, afterEach, beforeEach, expect, mock, setSystemTime, spyOn, test} from "bun:test";
import {act, StrictMode} from "react";
import {createRoot, type Root} from "react-dom/client";
import {dailyGame} from "./daily";
import {dayOf} from "./day";
import {lexicons} from "./lexicons";
import {addToHistory, type FinishedGame, loadHistory} from "./history";
import {compress, exportGames, readText} from "./historyFile";
import {persistIfInstalled} from "./persistence";
import {startGame} from "./rules";
import {saveGame} from "./savedGame";
import {saveMode} from "./savedMode";
import {Scramble} from "./scramble";
import {lexiconOf} from "./testLexicon";

let root: Root | undefined;

/** What `performance.now` returns. */
let now = 0;

/** Open the app with what is saved. */
async function open() {
    // Deal the same new boards every time.
    let state = 1;
    spyOn(Math, "random").mockImplementation(() => {
        state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
        return state / 0x80000000;
    });
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    const newRoot = createRoot(container);
    root = newRoot;
    await act(async () =>
        newRoot.render(
            <StrictMode>
                <Scramble />
            </StrictMode>,
        ),
    );
}

async function close() {
    await act(async () => root?.unmount());
    root = undefined;
}

/** Open the app again. The browser tests reload for real, which this can't. */
async function reopen() {
    await close();
    await open();
}

function find<E extends Element = HTMLElement>(selector: string): E {
    const element = document.querySelector<E>(selector);
    if (!element) {
        throw new Error(`there is no ${selector}`);
    }
    return element;
}

function tiles(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>(".board .letter")];
}

function textOf(elements: Iterable<Element>): string {
    return [...elements].map(element => element.textContent).join("");
}

function board(): string {
    return textOf(tiles());
}

function status(): string {
    return find(".status").textContent ?? "";
}

function button(name: string): HTMLButtonElement {
    const found = [...document.querySelectorAll("button")].find(
        e => (e.getAttribute("aria-label") ?? e.textContent) === name,
    );
    if (!found) {
        throw new Error(`there is no button ${name}`);
    }
    return found;
}

async function click(element: HTMLElement | undefined) {
    await act(async () => element?.click());
}

async function swap(i: number, j: number) {
    await click(tiles()[i]);
    await click(tiles()[j]);
}

async function press(key: string, options: KeyboardEventInit = {}) {
    const target = document.activeElement ?? document.body;
    await act(async () => {
        target.dispatchEvent(new KeyboardEvent("keydown", {key, bubbles: true, cancelable: true, ...options}));
    });
}

function select(label: string): HTMLSelectElement | undefined {
    const found = [...document.querySelectorAll("label")].find(e => e.firstChild?.textContent === label);
    return found?.querySelector("select") ?? undefined;
}

async function choose(label: string, value: string) {
    const element = select(label);
    if (!element) {
        throw new Error(`there is no choice of ${label}`);
    }
    await act(async () => {
        element.value = value;
        element.dispatchEvent(new Event("change", {bubbles: true}));
    });
}

beforeEach(() => {
    now = 0;
    spyOn(performance, "now").mockImplementation(() => now);
    localStorage.clear();
    saveMode("free");
    lexicons.tryUpdateDefault(lexicons.tryGet("English"));
    // Go on with a game that has just started, so that the board is known.
    const game = {...startGame(["a", "at", "tea"]), words: ["t", "ea", "ata"]};
    saveGame(lexiconOf(["a", "at", "tea"], "English"), game);
    // The app logs the solution, and the failures that these tests cause.
    spyOn(console, "log").mockImplementation(() => {});
    spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
    await close();
    mock.restore();
    setSystemTime();
});

afterAll(closeDom);

test("tapping two letters swaps them and counts a move", async () => {
    await open();
    expect(board()).toBe("TEAATA");
    expect(find(".par").textContent).toBe("Par: 3");
    expect(find(".solutions").textContent).toBe("1 solution");
    expect(find(".fewest").textContent).toBe("Min: 3");
    await click(tiles()[0]);
    expect(tiles()[0]?.getAttribute("aria-pressed")).toBe("true");
    await click(tiles()[5]);
    expect(board()).toBe("AEAATT");
    expect(find(".par").textContent).toBe("Par: 3");
    expect(status()).toStartWith("1 move");
});

test("par is explained by tapping it, and in the instructions", async () => {
    await open();
    // The browser is what opens it, so just check that the button is for the explanation.
    const about = document.getElementById(find(".par").getAttribute("popovertarget") ?? "");
    expect(about?.textContent).toStartWith("Par is the fewest swaps");
    expect(find('[aria-labelledby="help-title"]').textContent).toContain(about?.textContent ?? "no explanation");
});

test("words link to what they mean, and the hidden ones only show once the game is over", async () => {
    await open();
    const listed = () => [...document.querySelectorAll(".word-list li")].map(e => e.textContent);
    const before = board();
    await click(button("Words"));
    expect(listed().length).toBe(3);
    expect(
        listed()
            .map(text => text?.replace(/(Meaning|not a word)Report/, ""))
            .join(""),
    ).toBe(before);
    expect(find(".words").textContent).not.toContain("Hidden Words");
    await click(find(".words form[method=dialog] button"));
    await click(button("Give Up"));
    await click(button("Reset"));
    await click(button("Words"));
    expect(find(".words").textContent).toContain("Hidden Words");
    expect(listed().slice(3)).toEqual(["AMeaningReport", "ATMeaningReport", "TEAMeaningReport"]);
    expect(find<HTMLAnchorElement>(".words ul:last-of-type li:last-child a").href).toBe(
        "https://en.wiktionary.org/wiki/Special:Search?search=tea&go=Go#English",
    );
});

test("the arrow keys move between letters, and Escape deselects", async () => {
    await open();
    tiles()[0]?.focus();
    await press("ArrowDown");
    await press("ArrowDown");
    await press("End");
    const last = tiles()[5];
    expect(document.activeElement === last).toBeTrue();
    expect(last?.tabIndex).toBe(0);
    await click(last);
    expect(last?.getAttribute("aria-pressed")).toBe("true");
    await press("Escape");
    expect(last?.getAttribute("aria-pressed")).toBe("false");
});

test("shuffles undo from the button and the keyboard, but swaps don't", async () => {
    await open();
    expect(button("Undo").disabled).toBeTrue();
    await swap(1, 2);
    expect(button("Undo").disabled).toBeTrue();
    const swapped = board();
    await click(button("Shuffle"));
    const shuffled = board();
    await click(button("Shuffle"));
    expect(status()).toStartWith("3 moves");
    await click(button("Undo"));
    expect(board()).toBe(shuffled);
    await press("z", {ctrlKey: true});
    expect(board()).toBe(swapped);
    expect(status()).toStartWith("1 move");
    expect(button("Undo").disabled).toBeTrue();
});

test("a win is the best score, and is kept with its boards", async () => {
    await open();
    expect(document.querySelector(".best")).toBeNull();
    now += 3000;
    await swap(0, 2);
    expect(board()).toBe("AETATA");
    await swap(1, 3);
    now += 2500;
    await swap(3, 4);
    now += 1000;
    expect(board()).toBe("AATTEA");
    expect(status()).toBe("You won in 3 moves and 0:05!");
    expect(find(".best").textContent).toBe("Best: 3 moves and 0:05");
    expect(find(".average").textContent).toBe("Average: 3 moves and 0:05");
    expect(find(".won-of").textContent).toBe("Won 1 of 1");
    expect(document.querySelectorAll(".board.won")).toHaveLength(1);
    expect(button("Give Up").disabled).toBeTrue();

    await click(button("Undo"));
    expect(document.querySelectorAll(".board.won")).toHaveLength(0);
    await reopen();
    expect(status()).toStartWith("You won in 3 moves and 0:05!");
    expect(find(".best").textContent).toBe("Best: 3 moves and 0:05");

    await click(button("Past games"));
    expect(find<HTMLDialogElement>(".history").open).toBeTrue();
    expect(document.querySelectorAll(".history details")).toHaveLength(1);
    expect(find(".history summary").textContent).toStartWith("Won in 3 moves and 0:05");
    expect(textOf(document.querySelectorAll(".history .letter"))).toBe("TEAATAAATTEA");
});

test("past games can be sorted, and shown for only one lexicon and size", async () => {
    const add = (endedAt: number, numMoves: number, time: number, solution: readonly string[]) =>
        addToHistory({
            endedAt,
            lexicon: "English",
            outcome: {result: "won", numMoves, time},
            solution,
            start: solution,
            end: solution,
        });
    add(1, 9, 1000, ["a", "at", "tea"]);
    add(2, 4, 8000, ["a", "at", "tea"]);
    add(3, 1, 3000, ["a", "at"]);
    const listed = () =>
        [...document.querySelectorAll(".history summary")].map(e => /\d+ moves?/.exec(e.textContent ?? "")?.[0]);
    await open();
    await click(button("Past games"));
    expect(listed()).toEqual(["1 move", "4 moves", "9 moves"]);
    await choose("Order", "time");
    expect(listed()).toEqual(["9 moves", "1 move", "4 moves"]);
    await choose("Games", "English, size 3");
    expect(listed()).toEqual(["9 moves", "4 moves"]);
    await choose("Order", "moves");
    expect(listed()).toEqual(["4 moves", "9 moves"]);
});

test("reset goes back to the first board, but the moves still count, and a win keeps its score", async () => {
    await open();
    expect(button("Reset").disabled).toBeTrue();
    await swap(0, 5);
    now += 2000;
    await click(button("Reset"));
    expect(board()).toBe("TEAATA");
    expect(status()).toStartWith("1 move");
    expect(find('[role="timer"]').textContent).toBe("0:02");
    await click(button("Undo"));
    expect(board()).toBe("AEAATT");
    await click(button("Reset"));

    await solve("AATTEA");
    expect(status()).toBe("You won in 4 moves and 0:02!");
    await click(button("Reset"));
    expect(board()).toBe("TEAATA");
    await swap(0, 5);
    await solve("AATTEA");
    expect(document.querySelectorAll(".board.won")).toHaveLength(1);
    expect(status()).toBe("You won in 4 moves and 0:02!");
    expect(loadHistory()).toHaveLength(1);
});

async function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, "visibilityState", {value: state, configurable: true});
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));
}

test("the timer stops while the page is hidden, and goes on after it's opened again", async () => {
    const timer = () => find('[role="timer"]').textContent;
    await open();
    expect(timer()).toBe("0:00");
    now += 61_000;
    await setVisibility("hidden");
    expect(timer()).toBe("1:01");
    now += 1_000_000;
    await setVisibility("visible");
    now += 2000;
    await click(tiles()[0]);
    expect(timer()).toBe("1:03");

    now += 4000;
    await setVisibility("hidden");
    await setVisibility("visible");
    await reopen();
    expect(timer()).toBe("1:07");
    now += 1000;
    await click(button("New Game"));
    expect(timer()).toBe("0:00");
    now += 9000;
    await click(button("Undo"));
    expect(timer()).toBe("1:08");
});

test("giving up shows the solution, and keeps the board it was given up on", async () => {
    await open();
    await swap(1, 2);
    const end = board();
    await click(button("Give Up"));
    expect(board()).toBe("AATTEA");
    expect(document.querySelectorAll(".board.won")).toHaveLength(0);
    await reopen();
    expect(board()).toBe("AATTEA");
    expect(status()).toBe("Gave up in 1 move and 0:00");
    expect(document.querySelector(".average")).toBeNull();
    expect(find(".won-of").textContent).toBe("Won 0 of 1");

    await click(button("Past games"));
    expect(find(".history summary").textContent).toStartWith("Gave up in 1 move and 0:00");
    expect(textOf(document.querySelectorAll(".history .letter"))).toBe(`TEAATA${end}AATTEA`);
    const labels = [...document.querySelectorAll(".history figcaption")].map(e => e.textContent);
    expect(labels).toEqual(["Start", "When you gave up", "Hidden words"]);
});

test("undo goes back to the previous game, along with its size and lexicon", async () => {
    serveLexicon("Swedish (Svenska)", ["i", "in", "tin"]);
    await open();
    await swap(1, 2);
    const before = board();
    await click(button("New Game"));
    expect(board()).not.toBe(before);
    await click(button("Undo"));
    expect(board()).toBe(before);

    await choose("Size", "2");
    expect(tiles()).toHaveLength(3);
    await click(button("Undo"));
    expect(board()).toBe(before);
    expect(select("Size")?.value).toBe("3");

    await choose("Lexicon", "Swedish (Svenska)");
    expect(board()).toContain("I");
    await click(button("Undo"));
    expect(select("Lexicon")?.value).toBe("English");
    expect(select("Size")?.value).toBe("3");
    expect(board()).toBe(before);
    expect(button("Undo").disabled).toBeTrue();
    await reopen();
    expect(select("Lexicon")?.value).toBe("English");
    expect(board()).toBe(before);
});

test("the last game can still be played until a new lexicon loads", async () => {
    const {promise, resolve} = Promise.withResolvers<readonly string[]>();
    serveLexicon("French", promise);
    await open();
    await choose("Lexicon", "French");
    expect(document.body.textContent).toContain("Loading...");
    expect(select("Size")).toBeUndefined();
    await swap(0, 5);
    expect(board()).toBe("AEAATT");
    await act(async () => resolve(["a", "at"]));
    expect(tiles()).toHaveLength(3);
    expect(select("Size")?.value).toBe("2");
    expect(document.body.textContent).not.toContain("Loading...");
});

test("a slow download doesn't replace a lexicon chosen after it", async () => {
    const {promise, resolve} = Promise.withResolvers<readonly string[]>();
    serveLexicon("Italian", promise);
    serveLexicon("Spanish", ["a", "at", "tea"]);
    await open();
    await choose("Lexicon", "Italian");
    await choose("Lexicon", "Spanish");
    expect(select("Size")?.value).toBe("3");
    await act(async () => resolve(["a"]));
    // It has finished loading, so it would have been used by now.
    expect(lexicons.tryGet("Italian").getCached()).toBeDefined();
    expect(select("Lexicon")?.value).toBe("Spanish");
    expect(select("Size")?.value).toBe("3");
    expect(tiles()).toHaveLength(6);
});

test("a failed download can be retried", async () => {
    serveLexicon("Polish", 503);
    await open();
    await choose("Lexicon", "Polish");
    expect(find('[role="alert"]').textContent).toContain("This lexicon failed to load.");
    serveLexicon("Polish", ["a", "at"]);
    await click(button("Try Again"));
    expect(select("Size")?.value).toBe("2");
    expect(document.querySelector('[role="alert"]')).toBeNull();
});

test("a failed first download can be retried", async () => {
    serveLexicon("Danish (Dansk)", 503);
    lexicons.tryUpdateDefault(lexicons.tryGet("Danish (Dansk)"));
    await open();
    expect(tiles()).toHaveLength(0);
    expect(find('[role="alert"]').textContent).toContain("This lexicon failed to load.");
    serveLexicon("Danish (Dansk)", ["a", "at"]);
    await click(button("Try Again"));
    expect(tiles()).toHaveLength(3);
});

/** Fake whether the app is installed, and a browser that agrees to keep its data. Returns how often it's been asked. */
function mockPersistence(installed: boolean): () => number {
    let numAsked = 0;
    const storage = {
        persisted: async () => numAsked > 0,
        persist: async () => {
            numAsked++;
            return true;
        },
    };
    Object.defineProperty(navigator, "storage", {value: storage, configurable: true});
    const realMatchMedia = window.matchMedia.bind(window);
    spyOn(window, "matchMedia").mockImplementation(query =>
        realMatchMedia(query.includes("display-mode") ? (installed ? "all" : "not all") : query),
    );
    return () => numAsked;
}

test("the installed app asks to keep its data by itself", async () => {
    const numAsked = mockPersistence(true);
    await persistIfInstalled();
    expect(numAsked()).toBe(1);
    await open();
    await click(button("Give Up"));
    await click(button("Past games"));
    expect(document.querySelectorAll(".history details")).toHaveLength(1);
    expect(find(".history").textContent).not.toContain("Keep Them");
});

test("in a browser, only a button asks to keep the data", async () => {
    const numAsked = mockPersistence(false);
    await persistIfInstalled();
    await open();
    await click(button("Give Up"));
    await click(button("Past games"));
    expect(numAsked()).toBe(0);
    await click(button("Keep Them"));
    expect(find(".history").textContent).toContain("Your browser will keep these");
    expect(numAsked()).toBe(1);
});

/** Wait until `condition` holds. Compressing a file takes the browser an unknown number of steps. */
async function until(condition: () => boolean) {
    for (let i = 0; !condition(); i++) {
        if (i === 100) {
            throw new Error("it never happened");
        }
        await act(async () => Bun.sleep(1));
    }
}

async function importFile(file: File) {
    const input = find<HTMLInputElement>('input[type="file"]');
    Object.defineProperty(input, "files", {value: [file], configurable: true});
    // Every import in these tests says something else than the last one.
    const message = find(".transfer + p");
    const before = message.textContent;
    await act(async () => {
        input.dispatchEvent(new Event("change", {bubbles: true}));
    });
    await until(() => message.textContent !== before);
}

test("importing adds only the games that aren't here yet, and counts them in the stats", async () => {
    const win = (endedAt: number, numMoves: number): FinishedGame => ({
        endedAt,
        lexicon: "English",
        outcome: {result: "won", numMoves, time: 5000},
        solution: ["a", "at", "tea"],
        start: ["t", "ea", "ata"],
        end: ["a", "at", "tea"],
    });
    // Saved by an older version of the app, with milliseconds.
    localStorage.setItem("scramble.history.saved", JSON.stringify([win(1234, 9)]));
    await open();
    expect(find(".best").textContent).toBe("Best: 9 moves and 0:05");
    await click(button("Past games"));
    const text = exportGames([win(1234, 9), win(5000, 4), win(5000, 4)]);
    await importFile(new File([await compress(text)], "games.json.gz"));
    expect(find(".history").textContent).toContain("Added 1 game. 2 were already here.");
    expect(document.querySelectorAll(".history details")).toHaveLength(2);
    expect(find(".best").textContent).toBe("Best: 4 moves and 0:05");
    expect(loadHistory()).toHaveLength(2);
    await importFile(new File([text], "games.json"));
    expect(find(".history").textContent).toContain("Added 0 games. 3 were already here.");
    await importFile(new File(["hello"], "hello.txt"));
    expect(find(".history").textContent).toContain("That isn't a file of exported games.");
    expect(loadHistory()).toHaveLength(2);
});

test("exporting downloads every game", async () => {
    await open();
    await click(button("Past games"));
    expect(button("Export").disabled).toBeTrue();
    await click(button("Close"));
    await click(button("Give Up"));
    await click(button("Past games"));
    let blob: Blob | undefined;
    spyOn(URL, "createObjectURL").mockImplementation(value => {
        blob = value as Blob;
        return "blob:games";
    });
    let name = "";
    spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
        name = this.download;
    });
    await click(button("Export"));
    await until(() => name !== "");
    expect(name).toMatch(/^scramble-games-\d{4}-\d\d-\d\d\.json\.gz$/);
    expect(blob && (await readText(blob))).toBe(exportGames(loadHistory()));
});

/** The app's own lexicon for daily puzzles, as `testDom.ts` serves it. */
const dailyLexicon = lexiconOf(["a", "at", "tea"], "English");

function dailyBoard(day: string): string {
    return dailyGame(dailyLexicon, day).words.join("").toUpperCase();
}

test("the daily puzzle opens by default, and is gone on with after free play", async () => {
    localStorage.clear();
    await open();
    expect(board()).toBe(dailyBoard(dayOf(new Date())));
    expect(button("Daily").getAttribute("aria-pressed")).toBe("true");
    expect(select("Size")).toBeUndefined();
    expect(() => button("New Game")).toThrow();
    await swap(0, 1);
    const swapped = board();
    now += 5000;

    await click(button("Free Play"));
    expect(find('[role="timer"]').textContent).toBe("0:00");
    const free = board();
    await reopen();
    // The same day, it opens on the last choice.
    expect(select("Size")).toBeDefined();
    expect(board()).toBe(free);

    now += 60_000;
    await click(button("Daily"));
    expect(board()).toBe(swapped);
    expect(status()).toStartWith("1 move");
    expect(find('[role="timer"]').textContent).toBe("0:05");
});

/** Swap one letter after another into place, until it's won. */
async function solve(solution: string) {
    for (const [i, letter] of [...solution].entries()) {
        if (board()[i] !== letter && !document.querySelector(".board.won")) {
            await swap(i, board().indexOf(letter, i));
        }
    }
}

test("winning the daily puzzle each day is a streak, and can be shared", async () => {
    let copied = "";
    const clipboard = {writeText: async (text: string) => void (copied = text)};
    Object.defineProperty(navigator, "clipboard", {value: clipboard, configurable: true});
    const streak = () => find(".streak").textContent;
    setSystemTime(new Date(2026, 11, 21, 12));
    localStorage.clear();
    await open();
    expect(streak()).toBe("Streak: 0 days");
    expect(() => button("Share")).toThrow();
    await solve("AATTEA");
    expect(streak()).toBe("Streak: 1 day");

    // It stays on the same puzzle past midnight, until asked for the next.
    setSystemTime(new Date(2026, 11, 22, 0, 1));
    await setVisibility("visible");
    expect(status()).toStartWith("You won");
    await click(button("Play Today's Puzzle"));
    expect(board()).toBe(dailyBoard("2026-12-22"));
    expect(streak()).toBe("Streak: 1 day");
    await solve("AATTEA");
    expect(streak()).toBe("Streak: 2 days");
    await click(button("Share"));
    expect(find(".shared").textContent).toBe("Copied.");
    const [title, ...rest] = copied.split("\n");
    expect(title).toStartWith("Scramble, ");
    expect(rest[0]).toMatch(/^Won in \d moves? and 0:00 \(min \d\)$/);
    expect(rest.slice(1)).toEqual(["Streak: 2 days", "http://localhost/scramble/"]);

    await reopen();
    expect(status()).toStartWith("You won");
    expect(loadHistory().map(game => game.daily)).toEqual(["2026-12-21", "2026-12-22"]);
    await click(button("Past games"));
    expect(find(".history summary").textContent).toContain("Daily puzzle of ");

    setSystemTime(new Date(2026, 11, 23, 9));
    await reopen();
    expect(streak()).toBe("Streak: 2 days");
    await click(button("Give Up"));
    expect(streak()).toBe("Streak: 0 days");
});
