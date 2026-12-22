import {expect, type Locator, type Page, test} from "@playwright/test";

/** Serve `words` as the lexicon `name`, so that the boards are predictable and nothing big is downloaded. */
async function mockLexicon(page: Page, name: string, words: readonly string[]) {
    await page.route(`**/lexicons/${encodeURIComponent(name)}.txt*`, route => route.fulfill({body: words.join("\n")}));
}

/** Open the page, with a board that is a, at, and tea once it's solved, but isn't yet. */
async function openUnsolved(page: Page): Promise<Locator> {
    await page.goto("");
    const letters = page.getByTestId("letter");
    await expect(letters).toHaveCount(6);
    // Boards can start solved, or with the first and last letters the same.
    await expect(async () => {
        const [first, second, third, , , last] = await letters.allInnerTexts();
        const isUsable = first === "T" && last === "A" && second !== undefined && third !== undefined;
        if (!isUsable) {
            await page.getByRole("button", {name: "Shuffle"}).click();
        }
        expect(isUsable).toBe(true);
    }).toPass({intervals: [10]});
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
    await mockLexicon(page, "American English", ["a", "at", "tea"]);
});

test("a board of the real default lexicon is ready as soon as the page opens", async ({page}) => {
    await page.unroute("**/lexicons/American%20English.txt*");
    await page.goto("");
    await expect(page.getByTestId("letter")).toHaveCount(10);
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

test("shuffling keeps the move count", async ({page}) => {
    const letters = await openUnsolved(page);
    await letters.nth(0).click();
    await letters.nth(5).click();
    await page.getByRole("button", {name: "Shuffle"}).click();
    await expect(page.getByRole("status")).toContainText(/1 move\b/);
});

test("swapping the letters into words wins", async ({page}) => {
    const letters = await openUnsolved(page);
    const solution = [..."AATTEA"];
    for (const [i, letter] of solution.entries()) {
        const current = await letters.allInnerTexts();
        if (current[i] !== letter) {
            await letters.nth(i).click();
            await letters.nth(current.indexOf(letter, i)).click();
        }
    }
    await expect(letters).toHaveText(solution);
    await expect(page.getByRole("status")).toContainText("You won in");
    await expect(page.getByRole("button", {name: "Give Up"})).toBeDisabled();
});

test("undo takes back a swap and its move, from the button and the keyboard", async ({page}) => {
    const letters = await openUnsolved(page);
    const before = await letters.allInnerTexts();
    for (const undo of [
        () => page.getByRole("button", {name: "Undo"}).click(),
        () => page.keyboard.press("ControlOrMeta+z"),
    ]) {
        await letters.nth(0).click();
        await letters.nth(5).click();
        await expect(letters).toHaveText(swapped(before, 0, 5));
        await undo();
        await expect(letters).toHaveText(before);
        await expect(page.getByRole("status")).not.toContainText(/1 move\b/);
    }
});

test("a game goes on after a reload, and can still be undone", async ({page}) => {
    const letters = await openUnsolved(page);
    const before = await letters.allInnerTexts();
    // Swapping the two in the second row can't solve it, since the first is still T.
    await letters.nth(1).click();
    await letters.nth(2).click();
    await expect(letters).toHaveText(swapped(before, 1, 2));
    await page.reload();
    await expect(letters).toHaveText(swapped(before, 1, 2));
    await expect(page.getByRole("status")).toContainText(/1 move\b/);
    await page.getByRole("button", {name: "Undo"}).click();
    await expect(letters).toHaveText(before);
});

test("a finished game isn't resumed", async ({page}) => {
    await openUnsolved(page);
    await page.getByRole("button", {name: "Give Up"}).click();
    await expect(page.getByRole("status")).toContainText("Gave up");
    await page.reload();
    await expect(page.getByTestId("letter")).toHaveCount(6);
    await expect(page.getByRole("status")).not.toContainText("Gave up");
});

test("the instructions open and close", async ({page}) => {
    await page.goto("");
    const dialog = page.getByRole("dialog", {name: "How to Play"});
    await expect(dialog).toBeHidden();
    await page.getByRole("button", {name: "How to play"}).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", {name: "Close"}).click();
    await expect(dialog).toBeHidden();
});

for (const {month, date, background, color} of [
    {month: "December", date: "2026-12-10T12:00:00", background: "rgb(19, 224, 73)", color: "rgb(255, 0, 0)"},
    {month: "January", date: "2027-01-10T12:00:00", background: "rgb(27, 122, 53)", color: "rgb(255, 255, 255)"},
]) {
    test(`the colors of solved rows in ${month}`, async ({page}) => {
        await page.clock.setFixedTime(new Date(date));
        await openUnsolved(page);
        await page.getByRole("button", {name: "Give Up"}).click();
        await expect(page.getByTestId("letter").first()).toHaveCSS("background-color", background);
        await expect(page.getByTestId("letter").first()).toHaveCSS("color", color);
    });
}

for (const {width, height} of [
    {width: 320, height: 568},
    {width: 390, height: 664},
    {width: 740, height: 360},
]) {
    test(`everything fits the width of a ${width}x${height} screen`, async ({page}) => {
        await page.unroute("**/lexicons/American%20English.txt*");
        await page.setViewportSize({width, height});
        await page.goto("");
        for (const size of [4, 15]) {
            await page.getByLabel("Size").selectOption(`${size}`);
            await expect(page.getByTestId("letter")).toHaveCount((size * (size + 1)) / 2);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        }
    });
}
