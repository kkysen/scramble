import {expect, test} from "bun:test";
import {parseName} from "./names";

test("tidies up names", () => {
    expect(parseName("  Khyber \t\n Sen ")).toBe("Khyber Sen");
    expect(parseName("e\u0301")).toBe("\u00e9");
    expect(parseName("😀".repeat(20))).toBe("😀".repeat(20));
});

test("rejects names that are empty, too long, or can't be seen", () => {
    for (const name of [undefined, 1, "", " \n ", "a".repeat(21), "a\0", "a\u200b", "a\u202eb", "\u3164", "\u2800"]) {
        expect(() => parseName(name)).toThrow();
    }
});
