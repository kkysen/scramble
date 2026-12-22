import {type CSSProperties, type FC, useEffect, useRef, useState} from "react";
import {describeDay} from "./day";
import {type FinishedGame, type HistoryOrder, loadHistory, sortHistory} from "./history";
import {compress, exportGames, importGames} from "./historyFile";
import {loadPlayer} from "./leaderboard";
import {displayLetter} from "./letters";
import {isPersisted, persist} from "./persistence";
import {describeScore} from "./rules";
import {Select} from "./select";

/** How many games to show at first, and how many more each time. */
const pageSize = 50;

const orders: readonly {readonly value: HistoryOrder; readonly label: string}[] = [
    {value: "newest", label: "Newest"},
    {value: "moves", label: "Fewest moves"},
    {value: "time", label: "Fastest"},
];

const allKinds = "all";

/** Only the scores of games of the same kind can be compared. */
function kindOf({lexicon, solution}: FinishedGame): string {
    return `${lexicon}, size ${solution.length}`;
}

const SmallBoard: FC<{label: string; words: readonly string[]; solved: boolean}> = ({label, words, solved}) => (
    <figure>
        <figcaption>{label}</figcaption>
        <div
            className="small-board"
            role="img"
            aria-label={words.join(", ")}
            style={{"--size": words.length} as CSSProperties}
        >
            {words.map((word, row) => (
                <div key={row} className={solved ? "word solved" : "word"}>
                    {[...word].map((letter, column) => (
                        <span key={column} className="letter">
                            {displayLetter(letter)}
                        </span>
                    ))}
                </div>
            ))}
        </div>
    </figure>
);

const PastGame: FC<{game: FinishedGame}> = ({game: {endedAt, lexicon, outcome, solution, start, end, daily}}) => {
    const won = outcome.result === "won";
    const isSolution = end.join() === solution.join();
    return (
        <details>
            <summary>
                {won ? "Won" : "Gave up"} in {describeScore(outcome)}
                <small>
                    {daily !== undefined && `Daily puzzle of ${describeDay(daily)}. `}Size {solution.length}, {lexicon},{" "}
                    {new Date(endedAt).toLocaleString(undefined, {dateStyle: "medium", timeStyle: "short"})}
                </small>
            </summary>
            <SmallBoard label="Start" words={start} solved={false} />
            <SmallBoard label={won ? "Your words" : "When you gave up"} words={end} solved={won} />
            {!(won && isSolution) && <SmallBoard label="Hidden words" words={solution} solved />}
        </details>
    );
};

/** A button to ask the browser to keep the games, if it hasn't agreed to yet. */
const KeepGames: FC = () => {
    const [state, setState] = useState<"unknown" | "askable" | "kept" | "refused">("unknown");

    useEffect(() => {
        void isPersisted().then(persisted => {
            if (persisted === false) {
                setState("askable");
            }
        });
    }, []);

    switch (state) {
        case "unknown":
            return undefined;
        case "askable":
            return (
                <p>
                    Your browser can delete these if it runs low on space.{" "}
                    <button onClick={async () => setState((await persist()) ? "kept" : "refused")}>Keep Them</button>
                </p>
            );
        case "kept":
            return <p role="status">Your browser will keep these, unless you clear them.</p>;
        case "refused":
            return <p role="status">Your browser didn't agree to keep these. It might if you install the game.</p>;
    }
};

/** Save a file as if it were downloaded. */
function download(name: string, file: Blob) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    // Safari can still be reading it right after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Buttons to back the games up, or move them to another device. */
const Transfer: FC<{canExport: boolean; onImport: (games: readonly FinishedGame[]) => void}> = ({
    canExport,
    onImport,
}) => {
    const input = useRef<HTMLInputElement>(null);
    const [message, setMessage] = useState("");
    const [withPlayer, setWithPlayer] = useState(true);
    const player = loadPlayer();

    async function importFile(file: File) {
        const imported = await importGames(file);
        setMessage(imported.message);
        if (imported.games) {
            onImport(imported.games);
        }
    }

    return (
        <>
            <div className="transfer">
                <button
                    disabled={!canExport && !player}
                    onClick={async () => {
                        const today = new Date().toISOString().slice(0, 10);
                        download(
                            `scramble-games-${today}.json.gz`,
                            await compress(exportGames(loadHistory(), withPlayer ? player : undefined)),
                        );
                    }}
                >
                    Export
                </button>
                <button onClick={() => input.current?.click()}>Import</button>
                <input
                    ref={input}
                    type="file"
                    accept=".gz,.json,application/gzip,application/x-gzip,application/json"
                    aria-label="File to import"
                    hidden
                    onChange={async ({currentTarget}) => {
                        const file = currentTarget.files?.[0];
                        if (file) {
                            await importFile(file);
                        }
                        // So that the same file can be picked again.
                        currentTarget.value = "";
                    }}
                />
            </div>
            <p role="status">{message}</p>
            {player && (
                <label className="with-player">
                    <input
                        type="checkbox"
                        checked={withPlayer}
                        onChange={event => setWithPlayer(event.target.checked)}
                    />
                    Export my leaderboard key too, to go on as {player.name} on another device. Anyone who gets the file
                    could play as me.
                </label>
            )}
        </>
    );
};

/** Every finished game and its boards, behind a button. */
export const History: FC<{onImport: (games: readonly FinishedGame[]) => void}> = ({onImport}) => {
    const dialog = useRef<HTMLDialogElement>(null);
    const [games, setGames] = useState<readonly FinishedGame[]>([]);
    const [kind, setKind] = useState(allKinds);
    const [order, setOrder] = useState<HistoryOrder>("newest");
    const [numShown, setNumShown] = useState(pageSize);
    const kinds = [...new Set(games.map(kindOf))].sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
    const listed = sortHistory(
        games.filter(game => kind === allKinds || kindOf(game) === kind),
        order,
    );
    return (
        <>
            <button
                className="round"
                aria-label="Past games"
                onClick={() => {
                    setGames(loadHistory().reverse());
                    setKind(allKinds);
                    setOrder("newest");
                    setNumShown(pageSize);
                    dialog.current?.showModal();
                }}
            >
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                    <path
                        d="M12 7v5l3.5 2M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                    />
                </svg>
            </button>
            <dialog ref={dialog} className="history" aria-labelledby="history-title">
                <h2 id="history-title">Past Games</h2>
                {games.length > 0 && <KeepGames />}
                {games.length === 0 && <p>Games you win or give up on show up here.</p>}
                {games.length > 1 && (
                    <div className="options">
                        <Select
                            label="Games"
                            options={[
                                {value: allKinds, label: "All"},
                                ...kinds.map(kind => ({value: kind, label: kind})),
                            ]}
                            value={kind}
                            onChange={kind => {
                                setKind(kind);
                                setNumShown(pageSize);
                            }}
                        />
                        <Select
                            label="Order"
                            options={orders}
                            value={order}
                            onChange={value => {
                                setOrder(orders.find(e => e.value === value)?.value ?? "newest");
                                setNumShown(pageSize);
                            }}
                        />
                    </div>
                )}
                {listed.slice(0, numShown).map(game => (
                    // Its place among all of them, so that an open game stays open when they're sorted.
                    <PastGame key={games.indexOf(game)} game={game} />
                ))}
                {listed.length > numShown && (
                    <button onClick={() => setNumShown(numShown + pageSize)}>Show More</button>
                )}
                <Transfer
                    canExport={games.length > 0}
                    onImport={imported => {
                        setGames([...imported].reverse());
                        onImport(imported);
                    }}
                />
                <form method="dialog">
                    <button>Close</button>
                </form>
            </dialog>
        </>
    );
};
