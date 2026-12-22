import {type FC, useEffect, useRef} from "react";
import {dayNumber, dayOfNumber, isDay} from "./day";

/** There were no daily puzzles before this. */
const firstDay = "2026-12-01";

/** Choose a day up to `today`, by going to the one before or after, from the browser's calendar, or by typing it. */
export const DayPicker: FC<{day: string; today: string; onChange: (day: string) => void}> = ({
    day,
    today,
    onChange,
}) => {
    const input = useRef<HTMLInputElement>(null);

    // React doesn't control it, since that would take away a date that's only partly typed.
    useEffect(() => {
        if (input.current && input.current.value !== day) {
            input.current.value = day;
        }
    }, [day]);

    function move(numDays: number) {
        onChange(dayOfNumber(dayNumber(day) + numDays) ?? day);
    }

    return (
        <div className="days">
            <button className="round" aria-label="The day before" disabled={day <= firstDay} onClick={() => move(-1)}>
                ‹
            </button>
            <input
                ref={input}
                type="date"
                aria-label="Day"
                required
                min={firstDay}
                max={today}
                defaultValue={day}
                onChange={({target: {value}}) => {
                    // While typing a year, it starts out as one like 0002. Days like `2026-12-22` sort by date.
                    if (isDay(value) && value >= firstDay && value <= today) {
                        onChange(value);
                    }
                }}
                onBlur={({target}) => {
                    // Go back to the day shown if it was left as another one.
                    target.value = day;
                }}
            />
            <button className="round" aria-label="The day after" disabled={day >= today} onClick={() => move(1)}>
                ›
            </button>
        </div>
    );
};
