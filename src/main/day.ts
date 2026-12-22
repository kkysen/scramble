const msPerDay = 24 * 60 * 60 * 1000;

/** The day in the player's own time zone, like `2026-12-22`. */
export function dayOf(date: Date): string {
    const pad = (n: number, length: number) => `${n}`.padStart(length, "0");
    return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

/** Count days since 1970, so that the next day is always 1 more. */
export function dayNumber(day: string): number {
    // In UTC, where every day is as long.
    return Date.parse(`${day}T00:00:00Z`) / msPerDay;
}

/** The opposite of `dayNumber`, or nothing if there is no such day. */
export function dayOfNumber(number: number): string | undefined {
    const date = new Date(number * msPerDay);
    return Number.isInteger(number) && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : undefined;
}

export function isDay(value: unknown): value is string {
    // Some browsers read February 30 as March 2, so check that it's still the same day.
    return typeof value === "string" && dayOfNumber(dayNumber(value)) === value;
}

/** The day as the player's own language writes it. */
export function describeDay(day: string): string {
    return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {dateStyle: "medium", timeZone: "UTC"});
}

/** The same without the year, for where there is little room. */
export function describeDayBriefly(day: string): string {
    return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
    });
}

/** How long until the player's next midnight, in milliseconds. */
export function untilMidnight(date: Date): number {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime() - date.getTime();
}
