import {expect, type Locator, type Page, test} from "@playwright/test";
import {packWords} from "../src/main/packedLexicon";

/** Serve `words` as the lexicon `name`, so that the boards are predictable and nothing big is downloaded. */
async function mockLexicon(page: Page, name: string, words: readonly string[]) {
    await page.route(`**/lexicons/packed/${encodeURIComponent(name)}.txt*`, route =>
        route.fulfill({body: packWords(words)}),
    );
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

/** Open free play, with an unsolved board of a, at, and tea. */
async function openUnsolved(page: Page): Promise<Locator> {
    await page.goto("");
    await page.getByRole("button", {name: "Free Play"}).click();
    const letters = page.getByTestId("letter");
    // If the app starts to use random numbers differently, choose another seed that gives an unsolved board.
    await expect(letters).toHaveText([..."TEAATA"]);
    return letters;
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
    await mockLexicon(page, "English", ["a", "at", "tea"]);
});

test("dragging a letter onto another swaps them, and isn't a tap", async ({page}) => {
    await page.emulateMedia({reducedMotion: "no-preference"});
    const letters = await openUnsolved(page);
    let board = await letters.allInnerTexts();
    const from = await center(letters.nth(0));
    const to = await center(letters.nth(5));
    const pressed = page.locator('.letter[aria-pressed="true"]');

    // Outside the board, it goes back.
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await expect(letters).toHaveText(board);
    await expect(pressed).toHaveCount(0);
    expect(await center(letters.nth(0))).toEqual(from);

    // Slowly, and then in one flick.
    for (const [i, steps] of [10, 1].entries()) {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, {steps});
        await expect(letters.nth(5)).toHaveAttribute("aria-pressed", "true");
        await page.mouse.up();
        board = swapped(board, 0, 5);
        await expect(letters).toHaveText(board);
        await expect(pressed).toHaveCount(0);
        // Until the letters stop sliding, there is nothing to press where the next drag starts.
        await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished)));
        await expect(page.getByRole("status")).toContainText(i === 0 ? /1 move\b/ : /2 moves\b/);
    }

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

test("a whole game, by mouse and keyboard, across reloads", async ({page}) => {
    await page.clock.setFixedTime(new Date("2026-12-10T12:00:00"));
    const letters = await openUnsolved(page);
    const status = page.getByRole("status");
    await letters.nth(0).click();
    await letters.nth(2).click();
    await expect(letters).toHaveText([..."AETATA"]);
    await page.reload();
    await expect(letters).toHaveText([..."AETATA"]);
    await expect(status).toContainText(/1 move\b/);
    // Reloading saves the time first, and then the timer goes on by itself.
    const timer = page.getByRole("timer");
    await expect(timer).toHaveText(/0:0[1-9]/);
    await page.reload();
    expect(await timer.innerText()).toMatch(/0:0[1-9]/);

    // The browser is what turns these keys into clicks.
    await letters.nth(1).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowDown");
    await expect(letters.nth(3)).toBeFocused();
    await page.keyboard.press("Space");
    await expect(letters).toHaveText([..."AATETA"]);
    await letters.nth(3).click();
    await letters.nth(4).click();
    await expect(status).toContainText("You won in 3 moves and 0:0");
    // The background worker solves it too.
    await expect(page.getByText("Min: 3")).toBeVisible();
    // Tapping par explains it.
    const aboutPar = page.locator("#about-par");
    await expect(aboutPar).toBeHidden();
    await page.getByRole("button", {name: "Par: 3"}).click();
    await expect(aboutPar).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(aboutPar).toBeHidden();
    // Christmas colors, since it's December.
    await expect(letters.first()).toHaveCSS("background-color", "rgb(19, 224, 73)");
    await expect(letters.first()).toHaveCSS("color", "rgb(255, 0, 0)");

    await mockLexicon(page, "French", ["a", "at", "tea"]);
    await page.getByLabel("Lexicon").selectOption("French");
    await page.getByLabel("Size").selectOption("2");
    await expect(letters).toHaveCount(3);
    await page.reload();
    await expect(letters).toHaveCount(3);
    await expect(page.getByLabel("Lexicon")).toHaveValue("French");
    await page.getByRole("button", {name: "Past games"}).click();
    await expect(page.getByRole("dialog", {name: "Past Games"})).toContainText("Won in 3 moves and 0:0");
});

test("everything fits the width of small screens", async ({page}) => {
    await page.unroute("**/lexicons/packed/English.txt*");
    async function expectToFit() {
        for (const {width, height} of [
            {width: 320, height: 568},
            {width: 390, height: 664},
            {width: 740, height: 360},
        ]) {
            await page.setViewportSize({width, height});
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        }
    }
    // The daily puzzle, and then free play at the default size and a big one, with the real lexicon.
    await page.goto("");
    // One of the widest fonts, so that it fits in others too, whichever ones are installed here.
    await page.addStyleTag({content: 'body { font-family: "DejaVu Sans", Verdana, sans-serif }'});
    const letters = page.getByTestId("letter");
    await expect(letters).toHaveCount(15);
    await page.getByRole("button", {name: "Give Up"}).click();
    await expect(page.getByRole("button", {name: "Share"})).toBeVisible();
    await expectToFit();
    await page.getByRole("button", {name: "Free Play"}).click();
    await expect(letters).toHaveCount(10);
    for (const size of [4, 15]) {
        await page.getByLabel("Size").selectOption(`${size}`);
        await expect(letters).toHaveCount((size * (size + 1)) / 2);
        await expectToFit();
    }
    // The buttons are all in one row on most phones.
    await page.setViewportSize({width: 360, height: 660});
    const newGame = await page.getByRole("button", {name: "New Game"}).boundingBox();
    const giveUp = await page.getByRole("button", {name: "Give Up"}).boundingBox();
    expect(giveUp?.y).toBe(newGame?.y);
    // At size 5, choosing another size doesn't take scrolling, even with a phone browser's toolbars.
    await page.setViewportSize({width: 384, height: 660});
    await page.getByLabel("Size").selectOption("5");
    await expect(letters).toHaveCount(15);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(660);
});

test("the instructions open at the top, even when they don't fit", async ({page}) => {
    await page.setViewportSize({width: 390, height: 600});
    await page.goto("");
    await page.getByRole("button", {name: "How to play"}).click();
    await expect(page.getByRole("heading", {name: "How to Play"})).toBeInViewport({ratio: 1});
    await expect(page.getByRole("dialog").getByRole("button", {name: "Close"})).not.toBeInViewport();
});

test("any word can be typed in to report it", async ({page}) => {
    const reports: unknown[] = [];
    await page.route("**/words/reports", route => {
        // The browser asks if it can send JSON to another site first.
        if (route.request().method() === "POST") {
            reports.push(route.request().postDataJSON());
        }
        return route.fulfill({
            status: 204,
            headers: {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type"},
        });
    });
    const letters = await openUnsolved(page);
    await page.getByRole("button", {name: "Shuffle"}).click();
    const board = await letters.allInnerTexts();
    await page.getByRole("button", {name: "Words", exact: true}).click();
    const dialog = page.getByRole("dialog", {name: "Words"});
    const word = dialog.getByRole("textbox", {name: "Word", exact: true});
    const suggest = dialog.getByRole("button", {name: "Suggest as a Word"});
    await word.fill("two words");
    await expect(dialog).toContainText("Words can only have letters.");
    await expect(suggest).toBeDisabled();
    await word.fill("tea");
    await expect(dialog.getByRole("button", {name: "Report as Not a Word"})).toBeEnabled();
    await word.fill("Burn");
    const note = dialog.getByRole("textbox", {name: /What does it mean/});
    await note.pressSequentially("a small stream");
    // It undoes typing, and not the shuffle.
    await note.press("Control+z");
    await expect(letters).toHaveText(board);
    await note.fill("a small stream");
    await suggest.click();
    await expect(dialog).toContainText("Thanks for reporting BURN!");
    await expect(note).toHaveValue("");
    expect(reports).toEqual([{lexicon: "English", word: "burn", isInLexicon: false, note: "a small stream"}]);
});
