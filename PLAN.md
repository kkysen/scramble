# Plan

What is left to do, roughly in order.
Items marked "undecided" are proposals that still need a decision.

## 1. Gameplay

- [ ] Hints.
- [ ] Undecided: use two word lists, a small one to pick the hidden words from,
      and a larger one to accept answers from.
      The hidden words stay familiar, and real words aren't rejected.
- [ ] Stop printing the solution to the console.
      It is there on purpose for now.

## 2. Daily puzzle

- [ ] The same board for everyone each day.
- [ ] A result to share, and streaks.
- [ ] Undecided: whether it becomes the main mode, with free play alongside it.

## 3. Lexicons

All the current lexicons stay for now, with English the first to improve.

- [ ] Shrink the downloads.
      The lexicons are about 170 MB in total, and Polish alone is 49 MB (11 MB compressed).
- [ ] Undecided: which languages and English variants to keep.
- [ ] Undecided: drop very long words, which only matter for huge boards.

## Decided

- The best score is the fewest moves of any win, for each lexicon and size, and then the least time.
  Past games can be sorted by either, and shown for only one lexicon and size.
- The average score is only of wins, and games given up on are counted separately.
- Par is the fewest swaps from the first board to the hidden words, so it can be beaten with other words.
- The number of solutions and the fewest possible moves show during the whole game, which is an acceptable hint.
  Both are worked out in the background, for up to a second, and then show what was found so far.
  If the fewest moves aren't certain by then, it looks for fewer for about two more seconds,
  and then shows a range, from what no solution can beat to the best one found.
  If there are too many solutions to count, it shows an estimate, and then the exact number if that takes up to about
  8 more seconds on a laptop, which is enough for boards up to size 8.
- The timer only runs while the game is shown, and Undo doesn't take time back.
- Every game won or given up on is kept with its boards, in the browser only.
  The installed app asks the browser never to clear them, and otherwise only a button does.
- Past games are exported as readable JSON, and importing adds only the ones that aren't there yet.
  The file isn't signed, since imported games won't count for the leaderboard.
- `scramble.js` stays as the old version, and nothing here changes it.
- React stays.
- Boards that start solved are fine.
- Solved rows are red on green in December, for Christmas, and easier to read the rest of the year.
- Mid-game, Undo only takes back shuffles, or goes back to the previous game before the new one's first swap.
  A shuffle costs a move, and undoing it gives the move back,
  but then shuffling again gives the same board.
  Once a game ends, its score is locked, and Undo steps back through all of it, including giving up.
