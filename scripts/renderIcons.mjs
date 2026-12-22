import {promises as fsp} from "fs";
import {chromium} from "@playwright/test";
import {main} from "./run.mjs";

/**
 * Render `public/favicon.svg` into the PNG icons used when the app is installed.
 * They have a white background and a margin, since phones crop icons and fill in transparent parts.
 *
 * @return {Promise<void>}
 */
async function renderIcons() {
    const svg = await fsp.readFile("./public/favicon.svg", "utf8");
    const browser = await chromium.launch();
    try {
        for (const size of [192, 512]) {
            const page = await browser.newPage({viewport: {width: size, height: size}});
            await page.setContent(`
                <style>
                    body { margin: 0; background: white; }
                    svg { display: block; width: 76vw; margin: 12vw; }
                </style>
                ${svg}
            `);
            await page.screenshot({path: `./public/logo${size}.png`});
            await page.close();
        }
    } finally {
        await browser.close();
    }
}

main(async () => {
    await renderIcons();
})();
