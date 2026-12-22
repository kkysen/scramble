import {expect, test} from "bun:test";
import {isOpen} from "./dailyWindow";

test("a day is open while it's that day anywhere on Earth, and 6 hours after", () => {
    const openAt = (time: string) => isOpen("2026-12-22", Date.parse(time));
    expect(openAt("2026-12-21T09:59:59.999Z")).toBe(false);
    // Midnight in UTC+14.
    expect(openAt("2026-12-22T00:00:00+14:00")).toBe(true);
    expect(openAt("2026-12-22T23:59:59-12:00")).toBe(true);
    expect(openAt("2026-12-23T05:59:59.999-12:00")).toBe(true);
    expect(openAt("2026-12-23T06:00:00-12:00")).toBe(false);
});
