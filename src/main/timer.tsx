import {type FC, useEffect, useState} from "react";
import {formatTime, type Stopwatch} from "./time";

/** The time played, `time` plus what the stopwatch has counted since, if the game is still going. */
export const Timer: FC<{time: number; stopwatch: Stopwatch | undefined}> = ({time, stopwatch}) => {
    const [, setNumTicks] = useState(0);

    useEffect(() => {
        if (!stopwatch) {
            return;
        }
        let timeout: ReturnType<typeof setTimeout>;
        // An interval would drift, and then skip a second now and then.
        function wait(stopwatch: Stopwatch) {
            const untilNextSecond = 1000 - ((time + stopwatch.peek()) % 1000);
            timeout = setTimeout(() => {
                setNumTicks(n => n + 1);
                wait(stopwatch);
            }, untilNextSecond);
        }
        wait(stopwatch);
        return () => clearTimeout(timeout);
    }, [time, stopwatch]);

    return <span role="timer">{formatTime(time + (stopwatch?.peek() ?? 0))}</span>;
};
