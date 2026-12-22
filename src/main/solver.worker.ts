// Solves boards in the background, so that the page doesn't freeze.
import {type Puzzle, solve} from "./solver";

/** In milliseconds. It's short so that it doesn't use up a phone's battery. */
const maxTime = 1000;

addEventListener("message", ({data}: MessageEvent<Puzzle>) => postMessage(solve(data, maxTime)));
