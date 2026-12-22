import {type FC, useState} from "react";
import {Games} from "./game";
import {Help} from "./help";
import {type FinishedGame, loadHistory} from "./history";
import {History} from "./historyDialog";
import {isChristmas} from "./season";

export const Scramble: FC = () => {
    const [history, setHistory] = useState<readonly FinishedGame[]>(loadHistory);
    return (
        <main className={isChristmas(new Date()) ? "christmas" : undefined}>
            <header>
                <History onImport={setHistory} />
                <h1>Scramble</h1>
                <Help />
            </header>
            <Games history={history} setHistory={setHistory} />
        </main>
    );
};
