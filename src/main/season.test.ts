import {expect, test} from "bun:test";
import {isChristmas} from "./season";

test("Christmas is all of December", () => {
    expect(isChristmas(new Date(2026, 10, 30, 23, 59))).toBeFalse();
    expect(isChristmas(new Date(2026, 11, 1))).toBeTrue();
    expect(isChristmas(new Date(2026, 11, 31, 23, 59))).toBeTrue();
    expect(isChristmas(new Date(2027, 0, 1))).toBeFalse();
});
