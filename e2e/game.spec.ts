import {expect, type Page, test} from "@playwright/test";

/** Serve `words` as the lexicon `name`, so that the boards are predictable and nothing big is downloaded. */
async function mockLexicon(page: Page, name: string, words: readonly string[]) {
    await page.route(`**/lexicons/${encodeURIComponent(name)}.txt*`, route => route.fulfill({body: words.join("\n")}));
}

async function play(page: Page, size: number) {
    await page.getByLabel("Size").selectOption(`${size}`);
    await page.getByRole("button", {name: "Play"}).click();
}

test.beforeEach(async ({page}) => {
    await mockLexicon(page, "American English", ["a", "at", "tea"]);
});

test("the real default lexicon loads", async ({page}) => {
    await page.unroute("**/lexicons/American%20English.txt*");
    await page.goto("");
    await play(page, 5);
    await expect(page.getByTestId("letter")).toHaveCount(15);
});

test("tapping two letters swaps them and counts a move", async ({page}) => {
    await page.goto("");
    await play(page, 3);
    const letters = page.getByTestId("letter");
    await expect(letters).toHaveCount(6);
    const before = await letters.allInnerTexts();
    const after = before.with(0, before[5] ?? "").with(5, before[0] ?? "");
    await letters.nth(0).click();
    await letters.nth(5).click();
    await expect(letters).toHaveText(after);
    await expect(page.getByText("1 Moves")).toBeVisible();
});

test("shuffling keeps the move count", async ({page}) => {
    await page.goto("");
    await play(page, 3);
    const letters = page.getByTestId("letter");
    await letters.nth(0).click();
    await letters.nth(5).click();
    await page.getByRole("button", {name: "Shuffle"}).click();
    await expect(page.getByText("1 Moves")).toBeVisible();
});

test("swapping the letters into words wins", async ({page}) => {
    await page.goto("");
    await play(page, 3);
    const letters = page.getByTestId("letter");
    const solution = [..."AATTEA"];
    for (const [i, letter] of solution.entries()) {
        const current = await letters.allInnerTexts();
        if (current[i] !== letter) {
            await letters.nth(i).click();
            await letters.nth(current.indexOf(letter, i)).click();
        }
    }
    await expect(letters).toHaveText(solution);
    await expect(page.getByText("You Won!")).toBeVisible();
});
