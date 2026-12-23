import type {FC} from "react";

/** The icon of the button for past games. */
export const ClockIcon: FC<{size: number}> = ({size}) => (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <path
            d="M12 7v5l3.5 2M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
        />
    </svg>
);
