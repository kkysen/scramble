import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readdir, readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
import react from "@vitejs/plugin-react";
import {defineConfig, type Plugin} from "vite";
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

interface Manifest {
    readonly icons: readonly {readonly src: string}[];
}

/** Add a hash of each icon to its URL in the manifest, since Chrome only updates an installed icon if its URL changes. */
async function versionIcons(outDir: string) {
    const path = join(outDir, "manifest.json");
    const manifest = JSON.parse(await readFile(path, "utf8")) as Manifest;
    const icons = await Promise.all(
        manifest.icons.map(async icon => {
            const hash = createHash("sha256").update(await readFile(join(outDir, icon.src)));
            return {...icon, src: `${icon.src}?v=${hash.digest("hex").slice(0, 16)}`};
        }),
    );
    await writeFile(path, JSON.stringify({...manifest, icons}));
}

/** Tell the service worker, `sw/sw.ts`, which files to save: all of them except the lexicons. */
function precache(): Plugin {
    let outDir = "";
    return {
        name: "precache",
        apply: "build",
        configResolved(config) {
            outDir = join(config.root, config.build.outDir);
        },
        async closeBundle() {
            // Before the manifest is hashed below.
            await versionIcons(outDir);
            const entries = await readdir(outDir, {recursive: true, withFileTypes: true});
            const paths = entries
                .filter(entry => entry.isFile())
                .map(entry => join(entry.parentPath, entry.name).slice(outDir.length + 1))
                .filter(path => path !== "sw.js" && !path.startsWith("lexicons/"))
                .sort();
            const files: Record<string, string> = {};
            for (const path of paths) {
                const hash = createHash("sha256").update(await readFile(join(outDir, path)));
                files[path === "index.html" ? "" : path] = `sha256-${hash.digest("base64")}`;
            }
            const id = createHash("sha256").update(JSON.stringify(files)).digest("hex").slice(0, 16);
            const worker = join(outDir, "sw.js");
            const code = await readFile(worker, "utf8");
            await writeFile(worker, `const __PRECACHE__ = ${JSON.stringify({id, files})};\n${code}`);
        },
    };
}

export default defineConfig({
    // GitHub Pages serves the site from `https://kkysen.github.io/scramble/`.
    base: "/scramble/",
    plugins: [react(), precache()],
    build: {
        rolldownOptions: {
            input: {index: "index.html", sw: "sw/sw.ts"},
            // The service worker's name can't change, since browsers check that same file for updates.
            output: {entryFileNames: chunk => (chunk.name === "sw" ? "sw.js" : "assets/[name]-[hash].js")},
        },
    },
    define: {__BUILD_INFO__: JSON.stringify(buildInfo())},
});
