import {expect, test} from "bun:test";
import {dayNumber, dayOf, dayOfNumber, isDay, untilMidnight} from "./day";

test("a day lasts from midnight to midnight in the player's time zone", () => {
    expect(dayOf(new Date(2026, 11, 22, 0, 0))).toBe("2026-12-22");
    expect(dayOf(new Date(2026, 11, 22, 23, 59, 59))).toBe("2026-12-22");
    expect(dayOf(new Date(2027, 0, 1))).toBe("2027-01-01");
    expect(untilMidnight(new Date(2026, 11, 31, 23, 59, 58))).toBe(2000);
});

test("days are numbered in a row, even across months and leap days", () => {
    for (const [day, next] of [
        ["2026-12-31", "2027-01-01"],
        ["2028-02-28", "2028-02-29"],
        ["2028-02-29", "2028-03-01"],
    ] as const) {
        expect(dayNumber(next) - dayNumber(day)).toBe(1);
        expect(dayOfNumber(dayNumber(day))).toBe(day);
    }
});

test("only real days are days", () => {
    expect(isDay("2026-12-22")).toBeTrue();
    for (const value of ["2026-02-30", "2026-13-01", "2026-1-1", "today", "", 20261222, undefined]) {
        expect(isDay(value)).toBeFalse();
    }
    expect(dayOfNumber(Number.NaN)).toBeUndefined();
    expect(dayOfNumber(1e12)).toBeUndefined();
});
