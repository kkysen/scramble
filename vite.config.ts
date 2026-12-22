import {execFileSync} from "node:child_process";
import react from "@vitejs/plugin-react";
import {defineConfig} from "vite";
import packageJson from "./package.json" with {type: "json"};
import type {BuildInfo} from "./src/main/version";

function git(...args: readonly string[]): string {
    return execFileSync("git", args, {encoding: "utf8"}).trim();
}

/** The version is `major.minor` from `package.json`, then the number of commits, so every push has a new one. */
function buildInfo(): BuildInfo {
    if (git("rev-parse", "--is-shallow-repository") === "true") {
        throw new Error("the version counts commits, so it needs the full git history, not a shallow clone");
    }
    const [major, minor] = packageJson.version.split(".");
    return {
        version: `${major}.${minor}.${git("rev-list", "--count", "HEAD")}`,
        commit: git("rev-parse", "HEAD"),
        commitDate: git("log", "-1", "--format=%cI"),
        modified: git("status", "--porcelain") !== "",
    };
}

export default defineConfig({
    // GitHub Pages serves the site from `https://kkysen.github.io/scramble/`.
    base: "/scramble/",
    plugins: [react()],
    define: {__BUILD_INFO__: JSON.stringify(buildInfo())},
});
