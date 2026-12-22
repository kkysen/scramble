import {useEffect, useState} from "react";
import {dayOf, untilMidnight} from "./day";

/** The day it is now, even if the page stays open past midnight. */
export function useToday(): string {
    const [today, setToday] = useState(() => dayOf(new Date()));

    useEffect(() => {
        const update = () => setToday(dayOf(new Date()));
        // Timers can be a little early.
        const timeout = setTimeout(update, untilMidnight(new Date()) + 1000);
        // Timers don't count the time a device sleeps.
        document.addEventListener("visibilitychange", update);
        return () => {
            clearTimeout(timeout);
            document.removeEventListener("visibilitychange", update);
        };
    }, [today]);

    return today;
}
