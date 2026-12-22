// A simulated page for the tests of the interface, which takes far less CPU than a browser.
// It has no layout, CSS, or service worker, so the tests of those are in `e2e/`.
// Import this before React and the app, since they look for the page as soon as they're imported.
import {GlobalRegistrator} from "@happy-dom/global-registrator";
import {answersTo} from "./answers";
import {packWords} from "./packedLexicon";
import type {Puzzle} from "./solver";

// The simulated page replaces them with ones that check origins and connect for real.
const RealResponse = Response;
const RealRequest = Request;
const RealHeaders = Headers;

GlobalRegistrator.register({
    url: "http://localhost/scramble/",
    // It can't animate.
    settings: {device: {prefersReducedMotion: "reduce"}},
});

process.env["BASE_URL"] = "/scramble/";

/** What the server answers for a lexicon: its words, an HTTP error, or either of them later. */
type Answer = readonly string[] | number | Promise<readonly string[]>;

const answers = new Map<string, Answer>();

/** Set what downloading the lexicon `name` gives. The app keeps a lexicon it has downloaded, even in later tests. */
export function serveLexicon(name: string, answer: Answer) {
    answers.set(name, answer);
}

serveLexicon("American English", ["a", "at", "tea"]);

type Api = (request: Request) => Promise<Response>;

let api: {readonly origin: string; readonly answer: Api} | undefined;

/** Answer every request to `origin`. */
export function serveApi(origin: string, answer: Api) {
    api = {origin, answer};
}

async function fakeFetch(url: string, init?: RequestInit): Promise<Response> {
    if (api && url.startsWith(`${api.origin}/`)) {
        return api.answer(new RealRequest(url, init));
    }
    const name = /\/lexicons\/packed\/(.*)\.txt/.exec(decodeURIComponent(url))?.[1] ?? "";
    const answer = await answers.get(name);
    if (answer === undefined) {
        throw new Error(`the test doesn't serve ${url}`);
    }
    return typeof answer === "number" ? new RealResponse("", {status: answer}) : new RealResponse(packWords(answer));
}

const noCache = {
    match: async () => undefined,
    keys: async () => [],
    put: async () => {},
};

/** Solves the board right away, instead of in the background. */
class FakeWorker extends EventTarget {
    postMessage(puzzle: Puzzle) {
        queueMicrotask(() => {
            for (const data of answersTo(puzzle)) {
                this.dispatchEvent(new MessageEvent("message", {data}));
            }
        });
    }

    terminate() {}
}

Object.assign(globalThis, {
    Worker: FakeWorker,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: fakeFetch,
    Request: RealRequest,
    Response: RealResponse,
    Headers: RealHeaders,
    caches: {open: async () => noCache},
});

/** Take the simulated page away again, since `bun test` runs every file in the same process. */
export async function closeDom() {
    await GlobalRegistrator.unregister();
}
