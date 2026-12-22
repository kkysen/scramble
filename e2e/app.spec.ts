import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {createServer} from "node:http";
import type {AddressInfo} from "node:net";
import {extname, join} from "node:path";
import {test as base, expect, type Page} from "@playwright/test";

const contentTypes: {readonly [extension: string]: string} = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".txt": "text/plain",
};

/** Serves the build like GitHub Pages does, but can go offline and be updated. */
class Site {
    online = true;
    url = "";
    readonly requests: string[] = [];
    private readonly changed = new Map<string, string>();

    async read(path: string): Promise<string | Buffer> {
        return this.changed.get(path) ?? (await readFile(join("dist", path)));
    }

    /** Deploy a new version, with a different title. */
    async update(title: string) {
        const oldHtml = (await this.read("index.html")).toString();
        const html = oldHtml.replace(/<title>.*<\/title>/, `<title>${title}</title>`);
        const integrity = (s: string) => `sha256-${createHash("sha256").update(s).digest("base64")}`;
        const oldWorker = (await this.read("sw.js")).toString();
        const worker = oldWorker
            .replace(integrity(oldHtml), integrity(html))
            .replace(/"id":"[^"]*"/, `"id":"${encodeURIComponent(title)}"`);
        this.changed.set("index.html", html);
        this.changed.set("sw.js", worker);
    }
}

const test = base.extend<{site: Site}>({
    site: async ({}, use) => {
        const site = new Site();
        const server = createServer(async (request, response) => {
            if (!site.online) {
                request.socket.destroy();
                return;
            }
            const {pathname} = new URL(request.url ?? "", "http://localhost");
            const path = decodeURIComponent(pathname).replace(/^\/scramble\//, "") || "index.html";
            site.requests.push(path);
            try {
                const body = await site.read(path);
                response.setHeader("Content-Type", contentTypes[extname(path)] ?? "application/octet-stream");
                response.setHeader("Cache-Control", "max-age=600");
                response.end(body);
            } catch {
                response.statusCode = 404;
                response.end();
            }
        });
        await new Promise<void>(resolve => server.listen(0, "localhost", resolve));
        site.url = `http://localhost:${(server.address() as AddressInfo).port}/scramble/`;
        await use(site);
        server.closeAllConnections();
        server.close();
    },
});

test.use({serviceWorkers: "allow"});

async function open(page: Page, site: Site) {
    await page.goto(site.url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.getByRole("button", {name: "Free Play"}).click();
    await expect(page.getByLabel("Size")).toBeVisible();
    await savedLexicons(page, 1);
}

async function savedLexicons(page: Page, count: number) {
    await expect
        .poll(() => page.evaluate(async () => (await (await caches.open("scramble-lexicons")).keys()).length))
        .toBe(count);
}

test("the app and the lexicons already used work offline after one visit", async ({page, site}) => {
    await open(page, site);
    site.online = false;
    await page.reload();
    await page.getByLabel("Size").selectOption("5");
    await expect(page.getByTestId("letter")).toHaveCount(15);

    await page.getByLabel("Lexicon").selectOption("French");
    await expect(page.getByRole("alert")).toContainText("This lexicon failed to load.");
    site.online = true;
    await page.getByRole("button", {name: "Try Again"}).click();
    await expect(page.getByLabel("Size")).toBeVisible();
    await savedLexicons(page, 2);
});

test("a saved lexicon isn't downloaded again", async ({page, site}) => {
    await open(page, site);
    await page.reload();
    await expect(page.getByLabel("Size")).toBeVisible();
    expect(site.requests.filter(path => path.startsWith("lexicons/"))).toEqual([
        "lexicons/packed/American English.txt",
    ]);
});

test("an app left open finds a new version when it's shown again, and a tap reloads to it", async ({page, site}) => {
    await open(page, site);
    await expect(page.getByText("New version available.")).toBeHidden();
    await site.update("New Scramble");
    // Browsers check when a page opens too, but Chromium only seconds later.
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    // The old version keeps running until the tap.
    await expect(page.getByText("New version available.")).toBeVisible();
    await expect(page).toHaveTitle("Scramble");
    const letters = await page.getByTestId("letter").allInnerTexts();
    await page.getByRole("button", {name: "Reload"}).click();
    await expect(page).toHaveTitle("New Scramble");
    // The game goes on.
    await expect(page.getByTestId("letter")).toHaveText(letters);
    await expect(page.getByLabel("Size")).toBeVisible();
    await expect(page.getByText("New version available.")).toBeHidden();

    // Only the new version is still saved, along with the lexicon.
    const names = await page.evaluate(() => caches.keys());
    expect(names.sort()).toEqual(["scramble-app-New%20Scramble", "scramble-lexicons"]);
    site.online = false;
    await page.reload();
    await expect(page).toHaveTitle("New Scramble");
    await expect(page.getByLabel("Size")).toBeVisible();
});

test("the browser finds a new version by itself when the page opens", async ({page, site}) => {
    test.skip(!process.env["CI"], "Chromium waits seconds before it checks");
    await open(page, site);
    await site.update("New Scramble");
    await page.reload();
    await expect(page.getByText("New version available.")).toBeVisible();
});
