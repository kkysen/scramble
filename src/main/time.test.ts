import {expect, test} from "bun:test";
import {formatTime, Stopwatch} from "./time";

test("times are in minutes and seconds, and hours only when needed", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(9_999)).toBe("0:09");
    expect(formatTime(61_000)).toBe("1:01");
    expect(formatTime(3_599_999)).toBe("59:59");
    expect(formatTime(3_605_000)).toBe("1:00:05");
});

test("a stopwatch only counts while it runs, and each stretch once", () => {
    let now = 100;
    const stopwatch = new Stopwatch(() => now);
    now = 200;
    expect(stopwatch.take()).toBe(0);
    stopwatch.start();
    now = 250.75;
    stopwatch.start();
    expect(stopwatch.peek()).toBe(50);
    expect(stopwatch.take()).toBe(50);
    now = 251;
    // The rest of the last millisecond isn't lost.
    expect(stopwatch.take()).toBe(1);
    stopwatch.stop();
    now = 1000;
    expect(stopwatch.take()).toBe(0);
    stopwatch.start();
    now = 1010;
    expect(stopwatch.take()).toBe(10);
});
