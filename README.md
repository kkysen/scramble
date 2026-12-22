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

| Command           | What it does                                          |
| ----------------- | ----------------------------------------------------- |
| `bun run dev`     | Serve the app locally, and reload it on every edit    |
| `bun run build`   | Build the app for production into `dist/`             |
| `bun run preview` | Serve the production build in `dist/`                 |
| `bun check`       | Type check                                            |
| `bun lint`        | Lint                                                  |
| `bun fmt`         | Format                                                |

The app is served under `/scramble/`, as on GitHub Pages.

## Lexicons

The lexicons are the word lists in `public/lexicons/`.
These [`just`](https://just.systems) recipes manage them:

- `just addLexicon <name> <path>` adds the word list at `<path>` as the lexicon `<name>`.
- `just addAptLexicons` adds every word list in `/usr/share/dict/`.
  `just installAptLexicons` installs those word lists on Debian and Ubuntu.
- `just indexLexicons` regenerates `src/main/lexiconIndex.ts`.
  Run it after adding a lexicon.
