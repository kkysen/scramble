/** Save `value`, or if the browser has no room for it, go on without. */
export function trySave(key: string, value: unknown) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        console.error(e);
    }
}
