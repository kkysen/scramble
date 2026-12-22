import {type FC, useEffect, useState} from "react";
import {DailyPuzzle} from "./dailyPuzzle";
import {Games} from "./game";
import {Help} from "./help";
import {type FinishedGame, loadHistory} from "./history";
import {History} from "./historyDialog";
import {sendResults} from "./leaderboard";
import {type Mode, savedMode, saveMode} from "./savedMode";
import {isChristmas} from "./season";

const modes: readonly {readonly mode: Mode; readonly label: string}[] = [
    {mode: "daily", label: "Daily"},
    {mode: "free", label: "Free Play"},
];

export const Scramble: FC = () => {
    const [history, setHistory] = useState<readonly FinishedGame[]>(loadHistory);
    const [mode, setMode] = useState(savedMode);
    // Any that couldn't be sent the last time.
    useEffect(() => void sendResults(), []);
    // The one row above the board, which the mode being played adds to.
    const [bar, setBar] = useState<HTMLElement | null>(null);
    const Play = mode === "daily" ? DailyPuzzle : Games;
    return (
        <main className={isChristmas(new Date()) ? "christmas" : undefined}>
            <header>
                <History onImport={setHistory} />
                <h1>Scramble</h1>
                <Help />
            </header>
            <div className="bar" ref={setBar}>
                <div className="modes" role="group" aria-label="Mode">
                    {modes.map(e => (
                        <button
                            key={e.mode}
                            aria-pressed={mode === e.mode}
                            onClick={() => {
                                saveMode(e.mode);
                                setMode(e.mode);
                            }}
                        >
                            {e.label}
                        </button>
                    ))}
                </div>
            </div>
            <Play bar={bar} history={history} setHistory={setHistory} />
        </main>
    );
};
