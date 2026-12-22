import {defineConfig, devices} from "@playwright/test";

const url = "http://localhost:4173/scramble/";

// These test the production build, so run `bun run build` first, or use `bun run test:e2e`, which does.
export default defineConfig({
    testDir: "e2e",
    outputDir: ".scratch/test-results",
    fullyParallel: true,
    forbidOnly: !!process.env["CI"],
    reporter: "list",
    use: {baseURL: url, locale: "en-US", serviceWorkers: "block", trace: "retain-on-failure"},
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
