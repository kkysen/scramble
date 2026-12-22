import {expect, type Page, type Route, test} from "@playwright/test";

const words = ["a", "at", "tea"].join("\n");

async function chooseLexicon(page: Page, name: string) {
    await page.getByLabel("Lexicon").selectOption(name);
}

test.beforeEach(async ({page}) => {
    await page.route("**/lexicons/*.txt", route => route.fulfill({body: words}));
});

test("the chosen lexicon is restored after a reload", async ({page}) => {
    await page.goto("");
    await expect(page.getByLabel("Lexicon")).toHaveValue("American English");
    await chooseLexicon(page, "French");
    await expect(page.getByLabel("Size")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Lexicon")).toHaveValue("French");
});

test("`ß` is one letter", async ({page}) => {
    await page.route("**/lexicons/Ngerman.txt", route => route.fulfill({body: "ß\nßß\nßßß"}));
    await page.goto("");
    await chooseLexicon(page, "Ngerman");
    await page.getByLabel("Size").selectOption("3");
    await page.getByRole("button", {name: "Play"}).click();
    await expect(page.getByTestId("letter")).toHaveText(["ẞ", "ẞ", "ẞ", "ẞ", "ẞ", "ẞ"]);
});
