import {useEffect, useRef, useState} from "react";
import {flushSync} from "react-dom";
import {addToHistory, type FinishedGame, finishedGame} from "./history";
import {keepResult, type ResultOf, sendResults} from "./leaderboard";
import type {GameState} from "./rules";
import {saveSession} from "./savedGame";
import {continueGame, playedFor, resetSession, type Session, undoSession} from "./session";
import {submissionOf} from "./submission";
import {Stopwatch} from "./time";

/** What the leaderboard calls this game, if it can count. */
function resultOf({daily, lexicon, game: {ranked, solution}}: Session): ResultOf | undefined {
    if (daily !== undefined) {
        return {day: daily};
    }
    return ranked && {lexicon: lexicon.name, size: solution.length, number: ranked.number};
}

/** The game being played, which starts out as nothing, and the time spent on it. */
export function useSession(setHistory: (history: readonly FinishedGame[]) => void) {
    const [session, setSession] = useState<Session | undefined>();
    const [stopwatch] = useState(() => new Stopwatch());

    // Only count the time while the game is shown.
    useEffect(() => {
        function onVisibilityChange() {
            if (document.visibilityState === "visible") {
                stopwatch.start();
                return;
            }
            if (session) {
                // Closing the page hides it first, so save the time right now.
                flushSync(() => setSession(playedFor(session, stopwatch.take())));
            }
            stopwatch.stop();
        }
        if (document.visibilityState === "visible") {
            stopwatch.start();
        }
        document.addEventListener("visibilitychange", onVisibilityChange);
        return () => document.removeEventListener("visibilitychange", onVisibilityChange);
    });

    // Save the time when switching between the daily puzzle and free play too.
    const latest = useRef(session);
    useEffect(() => {
        latest.current = session;
    }, [session]);
    useEffect(
        () => () => {
            if (latest.current) {
                saveSession(playedFor(latest.current, stopwatch.take()));
            }
        },
        [stopwatch],
    );

    /** Go on to the next state of the game, and keep it if that ends it. */
    function play(last: Session, move: (game: GameState) => GameState) {
        const current = playedFor(last, stopwatch.take());
        const next = continueGame(current, move(current.game));
        if (!current.game.outcome) {
            const finished = finishedGame(next.lexicon.name, next.game, Date.now(), next.daily);
            if (finished) {
                setHistory(addToHistory(finished));
                const submission = submissionOf(next.game);
                const of = resultOf(next);
                if (of && submission) {
                    keepResult(of, submission);
                    void sendResults();
                }
            }
        }
        setSession(next);
    }

    /** Returns what it went back to, if anything. */
    function undo(last: Session): Session | undefined {
        const undone = undoSession(playedFor(last, stopwatch.take()));
        if (undone) {
            setSession(undone);
        }
        return undone;
    }

    function reset(last: Session) {
        setSession(resetSession(playedFor(last, stopwatch.take())));
    }

    return {session, setSession, stopwatch, play, undo, reset};
}
