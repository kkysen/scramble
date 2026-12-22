/** Milliseconds as `m:ss`, or `h:mm:ss` from an hour on. */
export function formatTime(time: number): string {
    const seconds = wholeSeconds(time);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const pad = (n: number) => `${n}`.padStart(2, "0");
    const rest = pad(seconds % 60);
    return hours > 0 ? `${hours}:${pad(minutes % 60)}:${rest}` : `${minutes}:${rest}`;
}

export function wholeSeconds(time: number): number {
    return Math.floor(time / 1000);
}

/** Measures the time played, a stretch at a time, in whole milliseconds. */
export class Stopwatch {
    private since: number | undefined;

    /** `now` never goes back, unlike `Date.now`. */
    constructor(private readonly now: () => number = () => performance.now()) {}

    /** Start it, unless it's already running. */
    start() {
        this.since ??= this.now();
    }

    stop() {
        this.since = undefined;
    }

    /** The time since it started, or since the last `take`. */
    peek(): number {
        return this.since === undefined ? 0 : Math.floor(this.now() - this.since);
    }

    /** The same, but start over from now. */
    take(): number {
        const time = this.peek();
        if (this.since !== undefined) {
            // Keep the rest of the last millisecond for the next time.
            this.since += time;
        }
        return time;
    }
}
