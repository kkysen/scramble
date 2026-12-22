import {type FC, useEffect, useState} from "react";
import {dailyLexiconName, streakOf} from "./daily";
import {describeDay} from "./day";
import {Game} from "./game";
import type {FinishedGame} from "./history";
import {LeaderboardButton} from "./leaderboardDialog";
import {lexicons} from "./lexicons";
import {LoadFailed} from "./loadFailed";
import {loadDaily} from "./savedGame";
import {openDaily, sessionStats, undoSession} from "./session";
import {useSession} from "./useSession";
import {useToday} from "./useToday";

export const DailyPuzzle: FC<{
    history: readonly FinishedGame[];
    setHistory: (history: readonly FinishedGame[]) => void;
}> = ({history, setHistory}) => {
    const today = useToday();
    // It stays the same after midnight, so that a game isn't taken away while it's played.
    const [day, setDay] = useState(today);
    const [failed, setFailed] = useState(false);
    const [numRetries, setNumRetries] = useState(0);
    const {session, setSession, stopwatch, play, undo} = useSession(setHistory);

    useEffect(() => {
        let isCurrent = true;
        (async () => {
            try {
                const lexicon = await lexicons.tryGet(dailyLexiconName).get();
                if (isCurrent) {
                    // Loading it doesn't count.
                    stopwatch.take();
                    setSession(openDaily(lexicon, day, loadDaily(day, lexicon)));
                }
            } catch (e) {
                console.error(e);
                if (isCurrent) {
                    setFailed(true);
                }
            }
        })();
        return () => {
            isCurrent = false;
        };
    }, [day, numRetries, setSession, stopwatch]);

    return (
        <>
            <div className="day">
                {describeDay(day)}
                <LeaderboardButton shown={{today: day}} />
            </div>
            {session && (
                <Game
                    session={session}
                    stats={sessionStats(session, history)}
                    streak={streakOf(history, day)}
                    stopwatch={stopwatch}
                    play={move => play(session, move)}
                    startNew={undefined}
                    onUndo={undoSession(session) && (() => undo(session))}
                />
            )}
            {day !== today && <button onClick={() => setDay(today)}>Play Today's Puzzle</button>}
            {!session && !failed && <div role="status">Loading...</div>}
            {failed && (
                <LoadFailed
                    onRetry={() => {
                        setFailed(false);
                        setNumRetries(numRetries + 1);
                    }}
                />
            )}
        </>
    );
};
