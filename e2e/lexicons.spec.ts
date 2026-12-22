import {expect, type Page, type Route, test} from "@playwright/test";

const words = ["a", "at", "tea"].join("\n");

async function chooseLexicon(page: Page, name: string) {
    await page.getByLabel("Lexicon").selectOption(name);
}

test.beforeEach(async ({page}) => {
    await page.route("**/lexicons/*.txt*", route => route.fulfill({body: words}));
});

test("the chosen lexicon is restored after a reload", async ({page}) => {
    await page.goto("");
    await expect(page.getByLabel("Lexicon")).toHaveValue("American English");
    await chooseLexicon(page, "French");
    await expect(page.getByLabel("Size")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Lexicon")).toHaveValue("French");
});

test("the last game can still be played until a new lexicon loads", async ({page}) => {
    await page.goto("");
    const letters = page.getByTestId("letter");
    await expect(letters).toHaveCount(6);
    const {promise: release, resolve} = Promise.withResolvers<void>();
    await page.route("**/lexicons/French.txt*", async route => {
        await release;
        await route.fulfill({body: "a\nat"});
    });
    await chooseLexicon(page, "French");
    await expect(page.getByText("Loading...")).toBeVisible();
    await expect(page.getByLabel("Size")).toBeHidden();
    const before = await letters.allInnerTexts();
    await letters.nth(0).click();
    await letters.nth(5).click();
    // Not the move count, since a board that starts solved stays won in 0 moves.
    await expect(letters).toHaveText(before.with(0, before[5] ?? "").with(5, before[0] ?? ""));
    resolve();
    await expect(letters).toHaveCount(3);
    await expect(page.getByLabel("Size")).toHaveValue("2");
    await expect(page.getByText("Loading...")).toBeHidden();
});

test("a slow download doesn't replace a lexicon chosen after it", async ({page}) => {
    await page.goto("");
    const {promise: frenchRoute, resolve} = Promise.withResolvers<Route>();
    await page.route("**/lexicons/French.txt*", route => resolve(route));
    await chooseLexicon(page, "French");
    const route = await frenchRoute;
    await chooseLexicon(page, "Spanish");
    await expect(page.getByLabel("Size")).toHaveValue("3");
    const response = page.waitForResponse("**/lexicons/French.txt*");
    await route.fulfill({body: "a"});
    await (await response).finished();
    // Give the late lexicon time to be used by mistake.
    await page.waitForTimeout(200);
    await expect(page.getByLabel("Lexicon")).toHaveValue("Spanish");
    await expect(page.getByLabel("Size")).toHaveValue("3");
    await expect(page.getByTestId("letter")).toHaveCount(6);
});

test("a failed download can be retried", async ({page}) => {
    await page.goto("");
    await page.route("**/lexicons/French.txt*", route => route.fulfill({status: 503}));
    await chooseLexicon(page, "French");
    await expect(page.getByRole("alert")).toContainText("This lexicon failed to load.");
    await page.unroute("**/lexicons/French.txt*");
    await page.getByRole("button", {name: "Try Again"}).click();
    await expect(page.getByLabel("Size")).toBeVisible();
    await expect(page.getByRole("alert")).toBeHidden();
});

test("a failed first download can be retried", async ({page}) => {
    await page.route("**/lexicons/American%20English.txt*", route => route.abort());
    await page.goto("");
    await expect(page.getByRole("alert")).toBeVisible();
    await page.unroute("**/lexicons/American%20English.txt*");
    await page.getByRole("button", {name: "Try Again"}).click();
    await expect(page.getByLabel("Size")).toBeVisible();
});

test("`ß` is one letter", async ({page}) => {
    await page.route("**/lexicons/Ngerman.txt*", route => route.fulfill({body: "ß\nßß\nßßß"}));
    await page.goto("");
    await chooseLexicon(page, "Ngerman");
    await expect(page.getByTestId("letter")).toHaveText(["ẞ", "ẞ", "ẞ", "ẞ", "ẞ", "ẞ"]);
});
