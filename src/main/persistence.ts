/** Whether the browser has agreed never to clear the saved games by itself, or nothing if it can't say. */
export async function isPersisted(): Promise<boolean | undefined> {
    // Older browsers don't have it, and neither do pages without HTTPS.
    if (!("storage" in navigator)) {
        return undefined;
    }
    try {
        return await navigator.storage.persisted();
    } catch (e) {
        console.warn(e);
        return undefined;
    }
}

/** Ask the browser never to clear the saved games by itself. Some browsers ask the user. */
export async function persist(): Promise<boolean> {
    try {
        return await navigator.storage.persist();
    } catch (e) {
        console.warn(e);
        return false;
    }
}

/** In the installed app, ask right away. Otherwise, it waits for the button in the past games. */
export async function persistIfInstalled() {
    if (matchMedia("(display-mode: standalone)").matches && (await isPersisted()) === false) {
        await persist();
    }
}
