import {dayOf} from "./day";
import {isObject} from "./savedGame";
import {trySave} from "./storage";

const key = "scramble.mode.saved";

export type Mode = "daily" | "free";

/** Each day opens on its daily puzzle, and then on whichever was last chosen that day. */
export function savedMode(): Mode {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
        return isObject(saved) && saved["mode"] === "free" && saved["day"] === dayOf(new Date()) ? "free" : "daily";
    } catch (e) {
        console.warn(e);
        return "daily";
    }
}

export function saveMode(mode: Mode) {
    trySave(key, {mode, day: dayOf(new Date())});
}
