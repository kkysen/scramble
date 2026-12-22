import {expect, type Locator, type Page, test} from "@playwright/test";

/** Serve `words` as the lexicon `name`, so that the boards are predictable and nothing big is downloaded. */
async function mockLexicon(page: Page, name: string, words: readonly string[]) {
    await page.route(`**/lexicons/${encodeURIComponent(name)}.txt*`, route => route.fulfill({body: words.join("\n")}));
}

/** Make every page load deal the same boards. None of the first few of a, at, and tea start solved. */
async function seedRandom(page: Page) {
    await page.addInitScript(() => {
        let state = 1;
        Math.random = () => {
            state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
            return state / 0x80000000;
        };
    });
}

/** Open the page, with an unsolved board of a, at, and tea. */
async function openUnsolved(page: Page): Promise<Locator> {
    await page.goto("");
    const letters = page.getByTestId("letter");
    // If the app starts to use random numbers differently, choose another seed that gives an unsolved board.
    await expect(letters).toHaveText([..."TEAATA"]);
    return letters;
}

/** Swap letters from inside the page, all at once. Real clicks are slower, and have their own tests. */
async function swapLetters(letters: Locator, ...swaps: readonly (readonly [number, number])[]) {
    await letters.evaluateAll(async (tiles, swaps) => {
        for (const i of swaps.flat()) {
            (tiles[i] as HTMLElement).click();
            // Let React render it, which happens between real clicks too.
            await new Promise(resolve => setTimeout(resolve));
        }
    }, swaps);
}

/** Swap an unsolved board from `openUnsolved` into words. */
async function solve(letters: Locator) {
    const solution = [..."AATTEA"];
    let current = await letters.allInnerTexts();
    const swaps: [number, number][] = [];
    for (const [i, letter] of solution.entries()) {
        if (current[i] !== letter) {
            const j = current.indexOf(letter, i);
            swaps.push([i, j]);
            current = swapped(current, i, j);
        }
    }
    await swapLetters(letters, ...swaps);
    await expect(letters).toHaveText(solution);
}

/** Press Shuffle, and return the board it gave. */
async function shuffle(page: Page): Promise<string[]> {
    await page.getByRole("button", {name: "Shuffle"}).click();
    return page.getByTestId("letter").allInnerTexts();
}

function swapped(letters: readonly string[], i: number, j: number): string[] {
    return letters.with(i, letters[j] ?? "").with(j, letters[i] ?? "");
}

async function center(locator: Locator): Promise<{x: number; y: number}> {
    const box = await locator.boundingBox();
    if (!box) {
        throw new Error("it isn't on the screen");
    }
    return {x: box.x + box.width / 2, y: box.y + box.height / 2};
}

test.beforeEach(async ({page}) => {
    await seedRandom(page);
    await mockLexicon(page, "American English", ["a", "at", "tea"]);
});

test("choosing a size starts a new game, and the size is restored after a reload", async ({page}) => {
    await page.goto("");
    const letters = page.getByTestId("letter");
    await expect(letters).toHaveCount(6);
    await page.getByLabel("Size").selectOption("2");
    await expect(letters).toHaveCount(3);
    await page.reload();
    await expect(letters).toHaveCount(3);
});

test("tapping two letters swaps them and counts a move", async ({page}) => {
    const letters = await openUnsolved(page);
    const before = await letters.allInnerTexts();
    await letters.nth(0).click();
    await expect(letters.nth(0)).toHaveAttribute("aria-pressed", "true");
    await letters.nth(5).click();
    await expect(letters).toHaveText(swapped(before, 0, 5));
    await expect(page.getByRole("status")).toContainText(/1 move\b/);
});

for (const {speed, steps} of [
    {speed: "slowly", steps: 20},
    {speed: "in one flick", steps: 1},
]) {
    test(`dragging a letter onto another ${speed} swaps them, and isn't a tap`, async ({page}) => {
        await page.emulateMedia({reducedMotion: "no-preference"});
        const letters = await openUnsolved(page);
        const before = await letters.allInnerTexts();
        const from = await center(letters.nth(0));
        const to = await center(letters.nth(5));
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, {steps});
        await expect(letters.nth(5)).toHaveAttribute("aria-pressed", "true");
        await page.mouse.up();
        await expect(letters).toHaveText(swapped(before, 0, 5));
        await expect(page.locator('.letter[aria-pressed="true"]')).toHaveCount(0);
        await expect(page.getByRole("status")).toContainText(/1 move\b/);
    });
}

test("dropping a letter outside the board puts it back", async ({page}) => {
    const letters = await openUnsolved(page);
    const before = await letters.allInnerTexts();
    const from = await center(letters.nth(0));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await expect(letters).toHaveText(before);
    await expect(page.locator('.letter[aria-pressed="true"]')).toHaveCount(0);
    expect(await center(letters.nth(0))).toEqual(from);
    // The next tap still works.
    await letters.nth(1).click();
    await expect(letters.nth(1)).toHaveAttribute("aria-pressed", "true");
});

test("letters can be dragged by touch", async ({page, browserName}) => {
    test.skip(browserName !== "chromium", "only Chromium can send real touches here");
    const letters = await openUnsolved(page);
    const before = await letters.allInnerTexts();
    const from = await center(letters.nth(0));
    const to = await center(letters.nth(5));
    const devTools = await page.context().newCDPSession(page);
    await devTools.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [from]});
    for (const t of [0.25, 0.5, 0.75, 1]) {
        const touch = {x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t};
        await devTools.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: [touch]});
    }
    await devTools.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
    await expect(letters).toHaveText(swapped(before, 0, 5));
});

test("letters can be swapped with only the keyboard", async ({page}) => {
    const letters = await openUnsolved(page);
    const before = await letters.allInnerTexts();
    await letters.nth(0).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("End");
    await expect(letters.nth(5)).toBeFocused();
    await page.keyboard.press("Space");
    await expect(letters).toHaveText(swapped(before, 0, 5));

    await page.keyboard.press("Enter");
    await expect(letters.nth(5)).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(letters.nth(5)).toHaveAttribute("aria-pressed", "false");
});

test("a whole game, across reloads, until it's won and kept", async ({page}) => {
    const letters = await openUnsolved(page);
    const start = await letters.allInnerTexts();
    const status = page.getByRole("status");
    const undo = page.getByRole("button", {name: "Undo"});
    await swapLetters(letters, [1, 2]);
    await expect(undo).toBeDisabled();
    const board = await letters.allInnerTexts();

    // Undo works from the button and the keyboard, and after a reload.
    const shuffled = await shuffle(page);
    const shuffledTwice = await shuffle(page);
    await expect(status).toContainText(/3 moves\b/);
    await page.reload();
    await expect(letters).toHaveText(shuffledTwice);
    await undo.click();
    await expect(letters).toHaveText(shuffled);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(letters).toHaveText(board);
    await expect(status).toContainText(/1 move\b/);
    await expect(undo).toBeDisabled();

    await expect(page.locator(".best")).toBeEmpty();
    await solve(letters);
    await expect(status).toContainText(/You won in \d+ moves!/);
    await expect(page.locator(".board.won")).toHaveCount(1);
    await expect(page.getByRole("button", {name: "Give Up"})).toBeDisabled();
    const [, moves = ""] = /in (\d+ moves)!/.exec(await status.innerText()) ?? [];
    await expect(page.locator(".best")).toHaveText(`Best: ${moves}`);
    await undo.click();
    await expect(page.locator(".board.won")).toHaveCount(0);

    await page.reload();
    await expect(status).toContainText(`You won in ${moves}!`);
    await expect(page.locator(".best")).toHaveText(`Best: ${moves}`);
    await page.getByRole("button", {name: "Past games"}).click();
    const pastGame = page.getByRole("dialog", {name: "Past Games"}).locator("details");
    await expect(pastGame).toContainText(`Won in ${moves}`);
    await pastGame.locator("summary").click();
    await expect(pastGame.locator(".letter")).toHaveText([...start, ..."AATTEA"]);
});

test("giving up shows the solution, and keeps the board it was given up on", async ({page}) => {
    const letters = await openUnsolved(page);
    const start = await letters.allInnerTexts();
    await swapLetters(letters, [1, 2]);
    const end = await letters.allInnerTexts();
    await page.getByRole("button", {name: "Give Up"}).click();
    await expect(letters).toHaveText([..."AATTEA"]);
    await expect(page.locator(".board.won")).toHaveCount(0);
    await page.reload();
    await expect(letters).toHaveText([..."AATTEA"]);
    await expect(page.getByRole("status")).toContainText("Gave up in 1 move");

    await page.getByRole("button", {name: "Past games"}).click();
    const dialog = page.getByRole("dialog", {name: "Past Games"});
    const pastGame = dialog.locator("details");
    await expect(pastGame).toContainText("Gave up in 1 move");
    await pastGame.locator("summary").click();
    await expect(pastGame.locator(".letter")).toHaveText([...start, ...end, ..."AATTEA"]);
    await expect(pastGame.locator("figcaption")).toHaveText(["Start", "When you gave up", "Hidden words"]);
    await dialog.getByRole("button", {name: "Close"}).click();
    await expect(dialog).toBeHidden();
});

test("undo goes back to the previous game, along with its size and lexicon", async ({page}) => {
    await mockLexicon(page, "British English", ["i", "in", "tin"]);
    const letters = await openUnsolved(page);
    await swapLetters(letters, [1, 2]);
    const before = await letters.allInnerTexts();
    const lexicon = page.getByLabel("Lexicon");
    const size = page.getByLabel("Size");
    const undo = page.getByRole("button", {name: "Undo"});

    await page.getByRole("button", {name: "New Game"}).click();
    await expect(letters).not.toHaveText(before);
    await undo.click();
    await expect(letters).toHaveText(before);

    await size.selectOption("2");
    await expect(letters).toHaveCount(3);
    await undo.click();
    await expect(letters).toHaveText(before);
    await expect(size).toHaveValue("3");

    await lexicon.selectOption("British English");
    await expect(letters.filter({hasText: "I"})).not.toHaveCount(0);
    await undo.click();
    await expect(lexicon).toHaveValue("American English");
    // It stays, rather than another new game starting over it.
    await expect(size).toHaveValue("3");
    await expect(letters).toHaveText(before);
    await expect(undo).toBeDisabled();
    await page.reload();
    await expect(lexicon).toHaveValue("American English");
    await expect(letters).toHaveText(before);
});

/** Fake whether the app is installed, and a browser that agrees to keep its data. Returns how often it's been asked. */
async function mockPersistence(page: Page, installed: boolean): Promise<() => number> {
    let numAsked = 0;
    page.on("console", message => {
        if (message.text() === "asked to persist") {
            numAsked++;
        }
    });
    await page.addInitScript(installed => {
        const realMatchMedia = window.matchMedia.bind(window);
        window.matchMedia = query =>
            realMatchMedia(query.includes("display-mode") ? (installed ? "all" : "not all") : query);
        let persisted = false;
        // Not on `navigator.storage` itself, since WebKit can replace it.
        StorageManager.prototype.persisted = async () => persisted;
        StorageManager.prototype.persist = async () => {
            console.log("asked to persist");
            persisted = true;
            return persisted;
        };
    }, installed);
    return () => numAsked;
}

test("the installed app asks to keep its data by itself", async ({page}) => {
    const numAsked = await mockPersistence(page, true);
    await openUnsolved(page);
    await expect.poll(numAsked).toBeGreaterThan(0);
    await page.getByRole("button", {name: "Give Up"}).click();
    await page.getByRole("button", {name: "Past games"}).click();
    await expect(page.locator(".history details")).toHaveCount(1);
    await expect(page.getByRole("button", {name: "Keep Them"})).toHaveCount(0);
});

test("in a browser, only a button asks to keep the data", async ({page}) => {
    const numAsked = await mockPersistence(page, false);
    await openUnsolved(page);
    await page.getByRole("button", {name: "Give Up"}).click();
    await page.getByRole("button", {name: "Past games"}).click();
    const keep = page.getByRole("button", {name: "Keep Them"});
    await expect(keep).toBeVisible();
    expect(numAsked()).toBe(0);
    await keep.click();
    await expect(page.getByText("Your browser will keep these")).toBeVisible();
    expect(numAsked()).toBe(1);
});

test("solved rows are in Christmas colors in December", async ({page}) => {
    await page.clock.setFixedTime(new Date("2026-12-10T12:00:00"));
    await openUnsolved(page);
    await page.getByRole("button", {name: "Give Up"}).click();
    await expect(page.getByTestId("letter").first()).toHaveCSS("background-color", "rgb(19, 224, 73)");
    await expect(page.getByTestId("letter").first()).toHaveCSS("color", "rgb(255, 0, 0)");
});

for (const {width, height} of [
    {width: 320, height: 568},
    {width: 390, height: 664},
    {width: 740, height: 360},
]) {
    test(`everything fits the width of a ${width}x${height} screen`, async ({page}) => {
        await page.unroute("**/lexicons/American%20English.txt*");
        await page.setViewportSize({width, height});
        await page.goto("");
        // The real lexicon, at the default size.
        await expect(page.getByTestId("letter")).toHaveCount(10);
        for (const size of [4, 15]) {
            await page.getByLabel("Size").selectOption(`${size}`);
            await expect(page.getByTestId("letter")).toHaveCount((size * (size + 1)) / 2);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        }
    });
}
