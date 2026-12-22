import type {FC} from "react";
import {Games} from "./game";
import {Help} from "./help";
import {History} from "./historyDialog";
import {isChristmas} from "./season";

export const Scramble: FC = () => {
    return (
        <main className={isChristmas(new Date()) ? "christmas" : undefined}>
            <header>
                <History />
                <h1>Scramble</h1>
                <Help />
            </header>
            <Games />
        </main>
    );
};
