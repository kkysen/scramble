/** What `trySave` saved, or null if there is nothing. Another version of the app can have saved it, so check it. */
export function loadSaved(key: string): unknown {
    try {
        return JSON.parse(localStorage.getItem(key) ?? "null");
    } catch (e) {
        console.warn(e);
        return undefined;
    }
}

/** Save `value`, or if the browser has no room for it, go on without. Returns whether it was saved. */
export function trySave(key: string, value: unknown): boolean {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (e) {
        console.error(e);
        return false;
    }
}
