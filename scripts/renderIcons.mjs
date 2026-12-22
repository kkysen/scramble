import {promises as fsp} from "fs";
import {chromium} from "@playwright/test";
import {main} from "./run.mjs";

/**
 * Render `public/favicon.svg` into the PNG icons used when the app is installed.
 * They have a white background and a margin, since phones crop icons and fill in transparent parts.
 *
 * Android crops the maskable one to its own icon shape, and only a centered circle, 80% as wide as the icon,
 * is sure to stay. The staircase's corners just fit in it, at 62% of the width and moved up to center them.
 *
 * @return {Promise<void>}
 */
async function renderIcons() {
    const svg = await fsp.readFile("./public/favicon.svg", "utf8");
    const browser = await chromium.launch();
    try {
        for (const {name, size, style} of [
            {name: "logo192", size: 192, style: "width: 76vw; margin: 12vw"},
            {name: "logo512", size: 512, style: "width: 76vw; margin: 12vw"},
            {name: "maskable512", size: 512, style: "width: 62vw; margin: 12vw 19vw"},
        ]) {
            const page = await browser.newPage({viewport: {width: size, height: size}});
            await page.setContent(`
                <style>
                    body { margin: 0; background: white; }
                    svg { display: block; ${style}; }
                </style>
                ${svg}
            `);
            await page.screenshot({path: `./public/${name}.png`});
            await page.close();
        }
    } finally {
        await browser.close();
    }
}

main(async () => {
    await renderIcons();
})();
