import type {FC} from "react";

export const LoadFailed: FC<{onRetry: () => void}> = ({onRetry}) => (
    <div role="alert">
        This lexicon failed to load. <button onClick={onRetry}>Try Again</button>
    </div>
);
