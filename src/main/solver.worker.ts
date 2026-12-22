// Solves boards in the background, so that the page doesn't freeze.
import {answersTo} from "./answers";
import type {Puzzle} from "./solver";

addEventListener("message", ({data}: MessageEvent<Puzzle>) => {
    for (const answer of answersTo(data)) {
        postMessage(answer);
    }
    close();
});
