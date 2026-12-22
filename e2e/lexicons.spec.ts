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

test("a lexicon can't be played until it loads", async ({page}) => {
    await page.goto("");
    await page.getByLabel("Size").selectOption("3");
    const {promise: release, resolve} = Promise.withResolvers<void>();
    await page.route("**/lexicons/French.txt*", async route => {
        await release;
        await route.fulfill({body: words});
    });
    await chooseLexicon(page, "French");
    await expect(page.getByRole("status")).toHaveText("Loading...");
    await expect(page.getByLabel("Size")).toBeHidden();
    await expect(page.getByRole("button", {name: "Play"})).toBeDisabled();
    resolve();
    await expect(page.getByLabel("Size")).toBeVisible();
    await expect(page.getByRole("status")).toBeHidden();
});

test("a slow download doesn't replace a lexicon chosen after it", async ({page}) => {
    await page.goto("");
    const {promise: frenchRoute, resolve} = Promise.withResolvers<Route>();
    await page.route("**/lexicons/French.txt*", route => resolve(route));
    await chooseLexicon(page, "French");
    const route = await frenchRoute;
    await chooseLexicon(page, "Spanish");
    await page.getByLabel("Size").selectOption("3");
    const response = page.waitForResponse("**/lexicons/French.txt*");
    await route.fulfill({body: "a"});
    await (await response).finished();
    // Give the late lexicon time to be used by mistake.
    await page.waitForTimeout(200);
    await expect(page.getByLabel("Lexicon")).toHaveValue("Spanish");
    await expect(page.getByLabel("Size")).toHaveValue("3");
    await page.getByRole("button", {name: "Play"}).click();
    await expect(page.getByTestId("letter")).toHaveCount(6);
});

test("a failed download can be retried", async ({page}) => {
    await page.goto("");
    await page.route("**/lexicons/French.txt*", route => route.fulfill({status: 503}));
    await chooseLexicon(page, "French");
    await expect(page.getByRole("alert")).toContainText("This lexicon failed to load.");
    await expect(page.getByRole("button", {name: "Play"})).toBeDisabled();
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
    await page.getByLabel("Size").selectOption("3");
    await page.getByRole("button", {name: "Play"}).click();
    await expect(page.getByTestId("letter")).toHaveText(["ẞ", "ẞ", "ẞ", "ẞ", "ẞ", "ẞ"]);
});
