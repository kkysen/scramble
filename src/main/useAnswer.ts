import {useEffect, useState} from "react";
import type {Lexicon} from "./lexicon";
import {type Answer, type Puzzle, wordsToTry} from "./solver";

/** Solve a board in the background. There is nothing until it's done, which takes up to about a second. */
export function useAnswer(lexicon: Lexicon, board: readonly string[], solution: readonly string[]): Answer | undefined {
    const [solved, setSolved] = useState<{readonly board: readonly string[]; readonly answer: Answer} | undefined>();

    useEffect(() => {
        const worker = new Worker(new URL("./solver.worker.ts", import.meta.url), {type: "module"});
        worker.addEventListener("message", ({data}: MessageEvent<Answer>) => {
            setSolved({board, answer: data});
            worker.terminate();
        });
        // The game can be played without it.
        worker.addEventListener("error", event => console.warn(event.message));
        const puzzle: Puzzle = {board, solution, words: wordsToTry(board, length => lexicon.wordsOfLength(length))};
        worker.postMessage(puzzle);
        return () => worker.terminate();
    }, [lexicon, board, solution]);

    return solved?.board === board ? solved.answer : undefined;
}
