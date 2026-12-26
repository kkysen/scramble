# Plan

What is left to do, roughly in order.
Items marked "undecided" are proposals that still need a decision.

## 1. Gameplay

- [ ] Stop printing the solution to the console.
      It is there on purpose for now.

## 2. Lexicons

- [ ] Undecided: which languages to keep.
- [ ] Undecided: drop very long words, which only matter for huge boards.

## Decided

- No hints.
- Each language has one lexicon, which is as complete as possible, and which the hidden words come from too.
  There are usually enough solutions that no one has to guess an obscure one.
- Words on the board link to the English Wiktionary for what they mean, whatever their language.
  Only rows that are already shown to be words do, and the hidden words only once the game is over.
- Players can report words that aren't real, or that a lexicon lacks, with an optional note, without joining.
  Reports don't say who sent them, and only the developer sees them, with `just wordReports`.
  They never change a lexicon by themselves.
- There is only one English, which takes both American and British spellings.
- There is one daily puzzle, of size 5 in English, the same for everyone, which changes at each player's midnight.
  Each day opens on it, and then on whichever of it and free play was last chosen that day.
- Every browser works the daily puzzle out from the date, so there is nothing to generate ahead of time.
  Its words are picked so that changing a few words of the lexicon rarely changes it,
  and its shuffles are the same for everyone too, so that no one is luckier.
- A streak is of daily puzzles won on days in a row. Giving up or missing a day breaks it.
  Only the first result of each day counts.
- The leaderboard ranks each daily puzzle by fewest moves and then time, and every result is kept.
  It is a Cloudflare Worker, in `worker/`, and its D1 database, on the free plan.
  The Worker plays the moves again to check a result, and then drops them.
  It can't tell a person from a solver, and can hardly check the time.
- There are no accounts, only a name and a secret key, which can move to another device along with the exported games.
  Nothing about a player is sent until they join, and leaving deletes everything of theirs.
- Winning asks players who haven't joined to, until they join or say no, and then never again.
  Giving up doesn't ask.
- Names aren't unique, and are case sensitive.
  Players with the same name are numbered in the order they joined, and the first has no number.
- All-time leaderboards rank the daily puzzles, and free play for each lexicon and size,
  by best score, most solved, average, or win rate.
  It takes 5 wins to be ranked by average, and 5 games by win rate, so that one lucky game isn't enough.
- The Worker deals the games of free play that count, up to 3 ahead of time, so that easy ones can't be made up.
  Skipping one counts as playing it without solving it, so that players can't look for easy ones for free.
  Games that weren't dealt, like after those run out offline, don't count.
- The global counts and averages are only of players on the leaderboard. Giving up counts there, but isn't ranked.
- A shared result has the moves, the time, and the streak, but none of the words.
- The best score is the fewest moves of any win, for each lexicon and size, and then the least time.
  Past games can be sorted by either, and shown for only one lexicon and size.
- The average score is only of wins, and games given up on are counted separately.
- Par is the fewest swaps from the first board to the hidden words, so it can be beaten with other words.
- The number of solutions and the fewest possible moves show during the whole game, as "Min", which gives away little enough.
  Both are worked out in the background, for up to a second, and then show what was found so far.
  If the fewest moves aren't certain by then, it looks for fewer for about two more seconds,
  and then shows a range, from what no solution can beat to the best one found.
  If there are too many solutions to count, it shows an estimate, and then the exact number if that takes up to about
  8 more seconds on a laptop, which is enough for boards up to size 8.
- The timer only runs while the game is shown, and Undo doesn't take time back.
- Every game won or given up on is kept with its boards, in the browser only.
  The installed app asks the browser never to clear them, and otherwise only a button does.
- Past games are exported as compressed JSON, and importing adds only the ones that aren't there yet.
  The file isn't signed, since imported games won't count for the leaderboard.
- `scramble.js` stays as the old version, and nothing here changes it.
- React stays.
- Boards that start solved are fine.
- Solved rows are red on green in December, for Christmas, and easier to read the rest of the year.
- Mid-game, Undo only takes back shuffles, or goes back to the previous game before the new one's first swap.
  A shuffle costs a move, and undoing it gives the move back,
  but then shuffling again gives the same board.
  Once a game ends, its score is locked, and Undo steps back through all of it, including giving up.
- Reset goes back to the first board, in the daily puzzle too. It isn't a move, but the moves and time so far still count,
  or solving a board, resetting it, and solving it again would be a way to a better score.
  Once a game has ended, its score is locked, so playing it again is just for fun.
