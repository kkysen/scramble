import type {FC} from "react";

export interface BuildInfo {
    readonly version: string;
    readonly commit: string;
    /** ISO 8601 */
    readonly commitDate: string;
    /** Whether there were uncommitted changes. */
    readonly modified: boolean;
}

/** `vite.config.ts` fills this in. */
declare const __BUILD_INFO__: BuildInfo;

const repoUrl = "https://github.com/kkysen/scramble";

/** The version in the corner, which opens to show the commit it was built from. */
export const Version: FC = () => {
    const {version, commit, commitDate, modified} = __BUILD_INFO__;
    // In the user's own locale and time zone.
    const date = new Date(commitDate).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
    });
    return (
        <details className="version">
            <summary>
                v{version}
                {modified && " (modified)"}
            </summary>
            <div>
                Commit{" "}
                <a href={`${repoUrl}/commit/${commit}`} target="_blank" rel="noreferrer">
                    {commit.slice(0, 7)}
                </a>
            </div>
            <time dateTime={commitDate}>{date}</time>
        </details>
    );
};
