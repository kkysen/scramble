// The service worker, which saves the app itself so that it opens offline.
// The page saves the lexicons, in `src/main/lexiconCache.ts`.

declare const self: ServiceWorkerGlobalScope;

/** `vite.config.ts` adds this to the top of the built file. */
declare const __PRECACHE__: {
    /** Different for every build. */
    readonly id: string;
    /** From each file's path in the build to its integrity hash. The page itself is `""`. */
    readonly files: {readonly [path: string]: string};
};

const {id, files} = __PRECACHE__;

// Every site on `kkysen.github.io` shares the same caches, so only ever touch the ones with this prefix.
const cachePrefix = "scramble-app-";
const cacheName = `${cachePrefix}${id}`;

function urlOf(path: string): string {
    return new URL(path, self.registration.scope).href;
}

async function save() {
    const cache = await caches.open(cacheName);
    // GitHub Pages lets browsers reuse files for 10 minutes, so skip their copies.
    // If a file is still from another version, its integrity fails, and the browser installs this again later.
    await cache.addAll(
        Object.entries(files).map(([path, integrity]) => new Request(urlOf(path), {cache: "reload", integrity})),
    );
}

async function deleteOldVersions() {
    const names = await caches.keys();
    await Promise.all(
        names.filter(name => name.startsWith(cachePrefix) && name !== cacheName).map(name => caches.delete(name)),
    );
}

async function respond(request: Request, path: string): Promise<Response> {
    const cache = await caches.open(cacheName);
    return (await cache.match(urlOf(path))) ?? fetch(request);
}

self.addEventListener("install", event => event.waitUntil(save()));

self.addEventListener("activate", event => event.waitUntil(deleteOldVersions()));

// A new version waits until the user reloads to it, or until the old one is closed everywhere.
self.addEventListener("message", event => {
    if (event.data === "activate") {
        event.waitUntil(self.skipWaiting());
    }
});

self.addEventListener("fetch", event => {
    const {request} = event;
    const {origin, pathname} = new URL(request.url);
    const url = `${origin}${pathname}`;
    const {scope} = self.registration;
    if (request.method !== "GET" || !url.startsWith(scope)) {
        return;
    }
    const path = url.slice(scope.length).replace(/^index\.html$/, "");
    if (Object.hasOwn(files, path)) {
        event.respondWith(respond(request, path));
    }
});
