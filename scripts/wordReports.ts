// Lists the words that players reported, the most reported first. `--local` lists those of `wrangler dev`.
import {join} from "node:path";
import {describeReports, reportsQuery, type ReportedWord} from "../worker/describeReports";

const root = join(import.meta.dir, "..");
const where = process.argv.includes("--local") ? "--local" : "--remote";
const command = ["d1", "execute", "scramble", where, "--json", "--config", "worker/wrangler.jsonc"];
const wrangler = Bun.spawn(["bunx", "wrangler", ...command, "--command", reportsQuery], {
    cwd: root,
    stdout: "pipe",
    stderr: "inherit",
});
const output = await new Response(wrangler.stdout).text();
if ((await wrangler.exited) !== 0) {
    // It writes errors there too.
    console.error(output);
    process.exit(1);
}
const [answer] = JSON.parse(output) as [{results: ReportedWord[]}];
console.log(describeReports(answer.results));
