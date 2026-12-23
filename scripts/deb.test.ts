import {expect, test} from "bun:test";
import {decode, readAr} from "./deb";

function entry(name: string, text: string): string {
    const header = `${name.padEnd(16)}${"0".padEnd(32)}${`${text.length}`.padEnd(10)}\`\n`;
    return header + text + (text.length % 2 === 1 ? "\n" : "");
}

test("the files of an archive are found by name, even after one of odd length", () => {
    const files = readAr(Buffer.from(`!<arch>\n${entry("odd", "abc")}${entry("even/", "wxyz")}`));
    expect([...files].map(([name, bytes]) => [name, bytes.toString()])).toEqual([
        ["odd", "abc"],
        ["even", "wxyz"],
    ]);
});

test("anything else isn't an archive", () => {
    expect(() => readAr(Buffer.from("<!DOCTYPE html>"))).toThrow("isn't an `ar` archive");
});

test("text is read as UTF-8, or else as Latin-1", () => {
    expect(decode(new Uint8Array([0xc3, 0xa5]))).toBe("å");
    expect(decode(new Uint8Array([0xe5]))).toBe("å");
});
