import {type FC, useEffect, useRef, useState} from "react";
import {describeStreak} from "./daily";
import {dayNumber, dayOfNumber, describeDay} from "./day";
import {
    describeError,
    describePlayer,
    fetchLeaderboard,
    fetchStats,
    joinLeaderboard,
    type Leaderboard,
    leaveLeaderboard,
    loadPlayer,
    type OwnPlayer,
    type PlayerStats,
    rename,
    sendResults,
} from "./leaderboard";
import {countMoves, describeScore} from "./rules";
import {formatTime} from "./time";

type Averages = Pick<Leaderboard, "averageMoves" | "averageTime">;

function describeAverage({averageMoves, averageTime}: Averages): string | undefined {
    return averageMoves === null || averageTime === null
        ? undefined
        : describeScore({numMoves: averageMoves, time: averageTime});
}

interface Row {
    readonly id: string;
    readonly rank: number;
    readonly label: string;
    readonly numMoves: number;
    readonly time: number;
    readonly streak: number;
}

const Ranking: FC<{board: Leaderboard}> = ({board: {ranking, you}}) => {
    const rows: Row[] = ranking.map(({name, number, ...win}) => ({
        ...win,
        label: name === null || number === null ? "Hidden name" : describePlayer({name, number}),
    }));
    // The ranking stops at the best ones, so add the player's own row below them.
    if (you && you.rank !== null && !rows.some(row => row.id === you.id)) {
        rows.push({...you, rank: you.rank, label: describePlayer(you)});
    }
    if (rows.length === 0) {
        return <p>No one on the leaderboard has solved it yet.</p>;
    }
    return (
        <table>
            <thead>
                <tr>
                    <th scope="col">#</th>
                    <th scope="col">Player</th>
                    <th scope="col">Moves</th>
                    <th scope="col">Time</th>
                    <th scope="col">Streak</th>
                </tr>
            </thead>
            <tbody>
                {rows.map(row => (
                    <tr key={row.id} className={row.id === you?.id ? "own" : undefined}>
                        <td>{row.rank}</td>
                        <td>
                            {row.label}
                            {row.id === you?.id && <span className="visually-hidden"> (you)</span>}
                        </td>
                        <td>{row.numMoves}</td>
                        <td>{formatTime(row.time)}</td>
                        <td>{row.streak}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};

/** A name to type in, and what to do with it. */
const NameForm: FC<{initial: string; label: string; disabled: boolean; onSubmit: (name: string) => void}> = ({
    initial,
    label,
    disabled,
    onSubmit,
}) => (
    <form
        className="name"
        onSubmit={event => {
            event.preventDefault();
            onSubmit(`${new FormData(event.currentTarget).get("name")}`);
        }}
    >
        <input
            name="name"
            aria-label="Your name"
            placeholder="Your name"
            autoComplete="nickname"
            required
            defaultValue={initial}
        />
        <button disabled={disabled}>{label}</button>
    </form>
);

const Joined: FC<{
    player: OwnPlayer;
    stats: PlayerStats | undefined;
    disabled: boolean;
    onRename: (name: string) => void;
    onLeave: () => void;
}> = ({player, stats, disabled, onRename, onLeave}) => {
    const [editing, setEditing] = useState<"name" | "leave" | undefined>();
    const average = stats && describeAverage(stats);
    return (
        <>
            <p>
                You're <b>{describePlayer(player)}</b>.
                {stats && (
                    <>
                        {" "}
                        You've solved {stats.won} of {stats.won + stats.gaveUp} daily puzzles here
                        {average !== undefined && `, in ${average} on average`}. {describeStreak(stats.currentStreak)},
                        and your best is {stats.bestStreak}.
                    </>
                )}
            </p>
            {editing === "name" && (
                <NameForm
                    initial={player.name}
                    label="Save"
                    disabled={disabled}
                    onSubmit={name => {
                        setEditing(undefined);
                        onRename(name);
                    }}
                />
            )}
            {editing === "leave" ? (
                <p>
                    This deletes your name and all your results from the leaderboard, for good. Your past games stay in
                    this browser.
                </p>
            ) : null}
            <div className="transfer">
                {editing === undefined ? (
                    <>
                        <button onClick={() => setEditing("name")}>Change Name</button>
                        <button onClick={() => setEditing("leave")}>Leave</button>
                    </>
                ) : (
                    <button onClick={() => setEditing(undefined)}>Cancel</button>
                )}
                {editing === "leave" && (
                    <button disabled={disabled} onClick={onLeave}>
                        Delete My Results
                    </button>
                )}
            </div>
        </>
    );
};

interface Loaded {
    readonly day: string;
    readonly board: Leaderboard;
    readonly stats: PlayerStats | undefined;
}

const Contents: FC<{today: string}> = ({today}) => {
    const [day, setDay] = useState(today);
    const [player, setPlayer] = useState(loadPlayer);
    const [loaded, setLoaded] = useState<Loaded | undefined>();
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const board = loaded?.day === day ? loaded.board : undefined;
    const average = board && describeAverage(board);

    useEffect(() => {
        let isCurrent = true;
        (async () => {
            try {
                // So that the player's own result is there.
                await sendResults();
                const [board, stats] = await Promise.all([
                    fetchLeaderboard(day, player),
                    player && fetchStats(today, player),
                ]);
                if (isCurrent) {
                    setLoaded({day, board, stats});
                }
            } catch (e) {
                if (isCurrent) {
                    setMessage(describeError(e));
                    // Only then, since anything new here would try again right away.
                    if (!loadPlayer()) {
                        setPlayer(undefined);
                    }
                }
            }
        })();
        return () => {
            isCurrent = false;
        };
    }, [day, today, player]);

    /** Do something that can change who the player is. */
    async function change(action: () => Promise<unknown>) {
        setBusy(true);
        setMessage("");
        try {
            await action();
        } catch (e) {
            setMessage(describeError(e));
        }
        setBusy(false);
        setPlayer(loadPlayer());
    }

    function move(numDays: number) {
        setMessage("");
        setDay(dayOfNumber(dayNumber(day) + numDays) ?? day);
    }

    return (
        <>
            <div className="days">
                <button className="round" aria-label="The day before" onClick={() => move(-1)}>
                    ‹
                </button>
                {describeDay(day)}
                <button className="round" aria-label="The day after" disabled={day >= today} onClick={() => move(1)}>
                    ›
                </button>
            </div>
            {board && (
                <>
                    <Ranking board={board} />
                    <p>
                        Solved by {board.won} of {board.won + board.gaveUp}{" "}
                        {board.won + board.gaveUp === 1 ? "player" : "players"} on the leaderboard
                        {average !== undefined && `, in ${average} on average`}. They've solved {board.allTimeWon} daily{" "}
                        {board.allTimeWon === 1 ? "puzzle" : "puzzles"} in all.
                    </p>
                    {board.you?.result === "gaveUp" && (
                        <p>You gave up in {countMoves(board.you.numMoves)}, which isn't ranked.</p>
                    )}
                </>
            )}
            {!board && message === "" && <p>Loading...</p>}
            <p role="status">{message}</p>
            {player ? (
                <Joined
                    // So that it goes back to the start after a change.
                    key={player.id}
                    player={player}
                    stats={loaded?.stats}
                    disabled={busy}
                    onRename={name => change(() => rename(player, name))}
                    onLeave={() => change(() => leaveLeaderboard(player))}
                />
            ) : (
                <>
                    <p>
                        Join to be ranked. That sends your name, and the result and moves of each daily puzzle you
                        finish, starting with the latest. Everyone can see your name, moves, time, and streak.
                    </p>
                    <NameForm
                        initial=""
                        label="Join"
                        disabled={busy}
                        onSubmit={name => change(() => joinLeaderboard(name))}
                    />
                </>
            )}
        </>
    );
};

/** The rankings of each day, behind a button. Nothing is sent or loaded until it's opened. */
export const LeaderboardButton: FC<{today: string}> = ({today}) => {
    const dialog = useRef<HTMLDialogElement>(null);
    // Counted so that each time it's opened, it loads again.
    const [numOpened, setNumOpened] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    return (
        <>
            <button
                onClick={() => {
                    setNumOpened(numOpened + 1);
                    setIsOpen(true);
                    dialog.current?.showModal();
                }}
            >
                Leaderboard
            </button>
            <dialog
                ref={dialog}
                className="history leaderboard"
                aria-labelledby="leaderboard-title"
                onClose={() => setIsOpen(false)}
            >
                <h2 id="leaderboard-title">Leaderboard</h2>
                {isOpen && <Contents key={numOpened} today={today} />}
                <form method="dialog">
                    <button>Close</button>
                </form>
            </dialog>
        </>
    );
};
