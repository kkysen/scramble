import {type FC, useEffect, useState} from "react";

/** Install the service worker, and call `onUpdate` with each new version of it once it's ready to be used. */
async function watchForUpdates(onUpdate: (worker: ServiceWorker) => void, signal: AbortSignal) {
    const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);

    function watch(worker: ServiceWorker | null) {
        function check() {
            // Without an active one, this is the first install, not an update.
            if (worker?.state === "installed" && registration.active) {
                onUpdate(worker);
            }
        }
        check();
        worker?.addEventListener("statechange", check, {signal});
    }

    watch(registration.waiting);
    watch(registration.installing);
    registration.addEventListener("updatefound", () => watch(registration.installing), {signal});

    // Browsers check for updates when a page opens, but an installed app can stay open for days.
    document.addEventListener(
        "visibilitychange",
        () => {
            if (document.visibilityState === "visible") {
                // This fails offline, and the next check is soon enough.
                registration.update().catch(console.warn);
            }
        },
        {signal},
    );
}

function reloadTo(worker: ServiceWorker) {
    function check() {
        // It can be active already, if another tab reloaded to it first.
        if (worker.state === "activated") {
            location.reload();
        }
    }
    check();
    worker.addEventListener("statechange", check);
    worker.postMessage("activate");
}

/** Say when there is a new version, and reload to it on a tap. */
export const Update: FC = () => {
    const [worker, setWorker] = useState<ServiceWorker | undefined>();

    useEffect(() => {
        // The service worker is only made by the build.
        if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
            return;
        }
        const controller = new AbortController();
        // Without a service worker, the app still works online.
        watchForUpdates(setWorker, controller.signal).catch(console.warn);
        return () => controller.abort();
    }, []);

    return (
        worker && (
            <div className="update" role="status">
                New version available. <button onClick={() => reloadTo(worker)}>Reload</button>
            </div>
        )
    );
};
