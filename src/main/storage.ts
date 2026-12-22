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
