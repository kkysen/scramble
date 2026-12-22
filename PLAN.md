# Plan

What is left to do, roughly in order.
Items marked "undecided" are proposals that still need a decision.

## 1. Interface

- [ ] Show a playable board as soon as the page opens, instead of asking for a size first.
- [ ] Put the title at the top, and the instructions out of the way of the board.
- [ ] Swap letters by dragging, as well as by tapping.
- [ ] Support the keyboard and screen readers.
      The letters are plain `div`s now, and should be buttons.
- [ ] Size the board and menus well on phones.
- [ ] Make solved rows easier to read than red on green.
- [ ] Animate swaps and wins, respecting `prefers-reduced-motion`.
- [ ] Add a dark mode.

## 2. Gameplay

- [ ] Undo.
- [ ] Hints.
- [ ] A timer and best scores.
- [ ] Resume the current board after a reload.
- [ ] Par: a target number of swaps to compare the move count to.
- [ ] Undecided: use two word lists, a small one to pick the hidden words from,
      and a larger one to accept answers from.
      The hidden words stay familiar, and real words aren't rejected.
- [ ] Stop printing the solution to the console.
      It is there on purpose for now.

## 3. Daily puzzle

- [ ] The same board for everyone each day.
- [ ] A result to share, and streaks.
- [ ] Undecided: whether it becomes the main mode, with free play alongside it.

## 4. Lexicons

All the current lexicons stay for now, with English the first to improve.

- [ ] Shrink the downloads.
      The lexicons are about 170 MB in total, and Polish alone is 49 MB (11 MB compressed).
- [ ] Undecided: which languages and English variants to keep.
- [ ] Undecided: drop very long words, which only matter for huge boards.

## 5. Installed app

- [ ] Play offline, with a service worker.
- [ ] Say when a new version is available, and reload to it on a tap,
      so that an installed app doesn't get stuck on an old version.

## 6. Code

- [ ] Move the rest of the game's rules out of the React components, into plain TypeScript.
      This keeps them easy to test, and React easy to replace.
- [ ] Format everything with `bun fmt` in its own commit, then check it in CI.
- [ ] Run the browser tests in Firefox and WebKit too, not only Chromium.

## Decided

- `scramble.js` stays as the old version, and nothing here changes it.
- React stays.
- Boards that start solved are fine.
