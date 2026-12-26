import type {D1Database, Fetcher, RateLimit} from "@cloudflare/workers-types";
import {handle} from "./api";

/** The bindings in `wrangler.jsonc`. */
interface Env {
    readonly DB: D1Database;
    readonly JOIN_LIMIT: RateLimit;
    readonly SUBMIT_LIMIT: RateLimit;
    readonly GAME_LIMIT: RateLimit;
    readonly REPORT_LIMIT: RateLimit;
    readonly ASSETS: Fetcher;
}

export default {
    fetch(request: Request, env: Env): Promise<Response> {
        return handle(request, env, Date.now());
    },
};
