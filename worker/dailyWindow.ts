import {dayNumber} from "../src/main/day";

const msPerHour = 60 * 60 * 1000;

/** The first time zone to reach a day is UTC+14, and the last to leave it is UTC-12. */
const opensBefore = 14 * msPerHour;
/** Then a few more hours, to finish a game that ran past midnight. */
const closesAfter = (12 + 6) * msPerHour;

/** How long each day's results are accepted for, in milliseconds. */
export const windowLength = opensBefore + 24 * msPerHour + closesAfter;

/** Whether the results of a day are accepted at `now`: while it's that day anywhere on Earth, and a bit after. */
export function isOpen(day: string, now: number): boolean {
    const opens = dayNumber(day) * 24 * msPerHour - opensBefore;
    return opens <= now && now < opens + windowLength;
}
