# Scramble

[Play Here](https://kkysen.github.io/scramble/)

Scramble is a word game.
Swap letters until every line of the board is a word.

It is built with [Bun](https://bun.com), [Vite](https://vite.dev), [React](https://react.dev), and TypeScript.

## Development

Install [Bun](https://bun.com/docs/installation) 1.5 or later, then the dependencies,
and build the lexicons, which takes a minute or two:

```sh
bun install
bun run lexicons
```

| Command             | What it does                                       |
| ------------------- | -------------------------------------------------- |
| `bun run lexicons`  | Build the lexicons that are missing or out of date |
| `bun run dev`       | Serve the app locally, and reload it on every edit |
| `bun run build`     | Build the app for production into `dist/`          |
| `bun run preview`   | Serve the production build in `dist/`              |
| `bun run test`      | Test everything that doesn't need a browser        |
| `bun run test:e2e`  | Build the app, and test it in Chromium             |
| `bun check --build` | Type check, including the service worker           |
| `bun lint`          | Lint                                               |
| `bun fmt`           | Format                                             |

`bun run test` is enough for most changes.
Plain `bun test` fails, since it runs every file on the same simulated page.
`bun run test:e2e` tests only what needs a real browser: dragging, layout, reloads, and the service worker.
Run it once, at the end of a change that touches any of those.
It uses only one Chromium, to keep laptops cool.
`bun run test:e2e:all` tests Firefox and WebKit too, like CI does on every push.
Run `just installHooks` once to run it before every push too, and stop the push if it fails.
Before the first `bun run test:e2e`, install its browsers with `bunx playwright install chromium firefox webkit`.

The version in the corner is `major.minor` from `package.json`, then the number of commits.

The app is served under `/scramble/`, as on GitHub Pages.

## Leaderboard

The leaderboard is a [Cloudflare Worker](https://developers.cloudflare.com/workers/) in `worker/`,
with a [D1](https://developers.cloudflare.com/d1/) database.
To try it locally, create its tables once, start it, and point the app at it:

```sh
bunx wrangler d1 migrations apply scramble --local --config worker/wrangler.jsonc
bunx wrangler dev --config worker/wrangler.jsonc
VITE_LEADERBOARD_URL=http://localhost:8787 bun run dev
```

It checks results with the same lexicons and code as the game,
so every push to `main` deploys it right before the site, after applying any new migrations to the real database.
The old Worker runs until the new one is deployed, so migrations have to work with both.
CI needs the repository secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`,
a token that can edit Workers scripts and D1.

`wrangler` first runs `worker/splitLexicons.ts`, which splits the lexicons into small files in `worker/lexicons/`,
so that the Worker only reads the few it needs.
It's at `https://scramble.khyber-sen.workers.dev`. To deploy it by hand:

```sh
bunx wrangler d1 migrations apply scramble --remote --config worker/wrangler.jsonc
bunx wrangler deploy --config worker/wrangler.jsonc
```

## Lexicons

The lexicons are the word lists in `lexicons/`.
The app downloads packed copies of them, which `vite.config.ts` makes with `src/main/packedLexicon.ts`,
and which are over 3 times smaller once compressed.
They aren't committed, since `scripts/buildLexicons.ts` can always build the same ones:
it downloads exact versions of their sources, and checks the lexicons against the hashes in `src/main/lexiconIndex.ts`.
Run `bun run lexicons` again after pulling a change to them.

To add a lexicon, or to use a newer version of a source, edit `scripts/buildLexicons.ts`,
and then run `just updateLexicons`, which builds them all and saves their new hashes.

Players can report words that a lexicon has and shouldn't, or the other way around.
`just wordReports` lists them, the most reported first, with links to look them up.
It takes being logged in to Cloudflare, with `bunx wrangler login`.

## License

The code is under the [MIT License](LICENSE).
The lexicons aren't: each is under the license of its source, listed in [`lexicons/README.md`](lexicons/README.md).
