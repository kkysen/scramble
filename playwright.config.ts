import {defineConfig, devices} from "@playwright/test";

const url = "http://localhost:4173/scramble/";

// These test the production build, so run `bun run build` first, or use `bun run test:e2e`, which does.
// That only tests Chromium, and `bun run test:e2e:all` tests every browser, like CI does.
// Recording traces slows every test down, so rerun a failed one with `--trace on` to get one.
export default defineConfig({
    testDir: "e2e",
    outputDir: ".scratch/test-results",
    fullyParallel: true,
    forbidOnly: !!process.env["CI"],
    // Leave most of the machine free, except on CI, which has nothing else to do.
    workers: process.env["CI"] ? "100%" : 4,
    reporter: "list",
    use: {
        baseURL: url,
        locale: "en-US",
        serviceWorkers: "block",
        // Clicks wait for animations to end, so only the tests of dragging have them.
        contextOptions: {reducedMotion: "reduce"},
    },
    projects: [
        {name: "chromium", use: {...devices["Desktop Chrome"]}},
        {name: "firefox", use: {...devices["Desktop Firefox"]}},
        {name: "webkit", use: {...devices["Desktop Safari"]}},
    ],
    webServer: {
        command: "bun run preview --port 4173 --strictPort",
        // Not `url`, which first checks that the port is unused: on WSL, that check can hang.
        wait: {stdout: /Local/},
    },
});
