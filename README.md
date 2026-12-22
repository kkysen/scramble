# Scramble

[Play Here](https://kkysen.github.io/scramble/)

Scramble is a word game.
Swap letters until every line of the board is a word.

It is built with [Bun](https://bun.com), [Vite](https://vite.dev), [React](https://react.dev), and TypeScript.

## Development

Install [Bun](https://bun.com/docs/installation) 1.5 or later, then the dependencies:

```sh
bun install
```

| Command             | What it does                                       |
| ------------------- | -------------------------------------------------- |
| `bun run dev`       | Serve the app locally, and reload it on every edit |
| `bun run build`     | Build the app for production into `dist/`          |
| `bun run preview`   | Serve the production build in `dist/`              |
| `bun test`          | Test the game and its interface, without a browser |
| `bun run test:e2e`  | Build the app, and test it in Chromium             |
| `bun check --build` | Type check, including the service worker           |
| `bun lint`          | Lint                                               |
| `bun fmt`           | Format                                             |

`bun test` is enough for most changes.
`bun run test:e2e` tests only what needs a real browser: dragging, layout, reloads, and the service worker.
Run it once, at the end of a change that touches any of those.
It uses only one Chromium, to keep laptops cool.
`bun run test:e2e:all` tests Firefox and WebKit too, like CI does on every push.
Before the first `bun run test:e2e`, install its browsers with `bunx playwright install chromium firefox webkit`.

The version in the corner is `major.minor` from `package.json`, then the number of commits.

The app is served under `/scramble/`, as on GitHub Pages.

## Lexicons

The lexicons are the word lists in `public/lexicons/`.
These [`just`](https://just.systems) recipes manage them:

- `just addLexicon <name> <path>` adds the word list at `<path>` as the lexicon `<name>`.
- `just addAptLexicons` adds every word list in `/usr/share/dict/`.
  `just installAptLexicons` installs those word lists on Debian and Ubuntu.
- `just indexLexicons` regenerates `src/main/lexiconIndex.ts`.
  Run it after adding or changing a lexicon, or saved copies of the old one stay in use.
