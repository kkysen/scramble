// Lexicons are saved once they're downloaded, so that the ones already used can be played offline.
// The service worker doesn't do this, since it isn't running yet for the first download.

// Every site on `kkysen.github.io` shares the same caches, so this needs the prefix.
const cacheName = "scramble-lexicons";

/** `url` has the version of the lexicon in its query, so a saved lexicon is never out of date. */
export async function savedLexicon(url: string): Promise<string | undefined> {
    try {
        const cache = await caches.open(cacheName);
        const response = await cache.match(url);
        return await response?.text();
    } catch (e) {
        // Browsers can turn off storage, and then there is only the network.
        console.warn(e);
        return undefined;
    }
}

export async function saveLexicon(url: string, text: string): Promise<void> {
    try {
        const cache = await caches.open(cacheName);
        const oldVersions = await cache.keys(url, {ignoreSearch: true});
        await Promise.all(oldVersions.map(request => cache.delete(request)));
        await cache.put(url, new Response(text));
    } catch (e) {
        // The storage can be full or turned off, but the lexicon can still be played now.
        console.warn(e);
    }
}
