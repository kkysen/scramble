import {execFileSync} from "node:child_process";
import {expect, test} from "@playwright/test";

function git(...args: readonly string[]): string {
    return execFileSync("git", args, {encoding: "utf8"}).trim();
}

test.use({timezoneId: "Asia/Tokyo"});

test("the version shows its commit, in the user's time zone", async ({page}) => {
    await page.goto("");
    const commit = page.getByRole("link", {name: git("rev-parse", "--short=7", "HEAD")});
    await expect(commit).toBeHidden();
    await page.getByText(`v1.0.${git("rev-list", "--count", "HEAD")}`).click();
    await expect(commit).toBeVisible();
    const time = page.locator(".version time");
    const commitDate = git("log", "-1", "--format=%cI");
    await expect(time).toHaveAttribute("datetime", commitDate);
    await expect(time).toHaveText(
        new Date(commitDate).toLocaleString("en-US", {
            dateStyle: "medium",
            timeStyle: "medium",
            timeZone: "Asia/Tokyo",
        }),
    );
});
