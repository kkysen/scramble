import {type FC, useEffect, useId, useRef, useState, useSyncExternalStore} from "react";
import {describeStreak} from "./daily";
import {DayPicker} from "./dayPicker";
import {
    declineToJoin,
    describeError,
    describePlayer,
    fetchLeaderboard,
    fetchStandings,
    fetchStats,
    joinLeaderboard,
    type Leaderboard,
    leaveLeaderboard,
    loadPlayer,
    onPlayerChange,
    type OwnPlayer,
    type PlayerStats,
    rename,
    sendResults,
    shouldAskToJoin,
    type Standings,
} from "./leaderboard";
import {beginRanked} from "./rankedGames";
import {countMoves, describeScore} from "./rules";
import {type BoardKind, minRankedSize, type StandingsOrder} from "./standings";
import {KindSelect, OrderSelect, StandingsTable} from "./standingsView";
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

/** What to open on: the daily puzzle, or free play, and whether the game being played counts for it. */
export type Shown = {readonly today: string} | {readonly kind: BoardKind; readonly isRanked: boolean};

const DayResults: FC<{board: Leaderboard}> = ({board}) => {
    const average = describeAverage(board);
    const numPlayers = board.won + board.gaveUp;
    return (
        <>
            <Ranking board={board} />
            <p>
                Solved by {board.won} of {numPlayers} {numPlayers === 1 ? "player" : "players"} on the leaderboard
                {average !== undefined && `, in ${average} on average`}. They've solved {board.allTimeWon} daily{" "}
                {board.allTimeWon === 1 ? "puzzle" : "puzzles"} in all.
            </p>
            {board.you?.result === "gaveUp" && (
                <p>You gave up in {countMoves(board.you.numMoves)}, which isn't ranked.</p>
            )}
        </>
    );
};

interface Loaded {
    /** What was asked for. */
    readonly key: string;
    readonly board?: Leaderboard;
    readonly standings?: Standings;
    readonly stats?: PlayerStats | undefined;
}

const Contents: FC<{shown: Shown; joinFirst: boolean}> = ({shown, joinFirst}) => {
    const today = "today" in shown ? shown.today : undefined;
    // The day whose ranking is shown, or nothing for all time.
    const [day, setDay] = useState(today);
    const [order, setOrder] = useState<StandingsOrder>("best");
    const [kind, setKind] = useState(
        "kind" in shown ? {...shown.kind, size: Math.max(shown.kind.size, minRankedSize)} : undefined,
    );
    const [player, setPlayer] = useState(loadPlayer);
    const [loaded, setLoaded] = useState<Loaded | undefined>();
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const key = JSON.stringify(day ?? [order, kind]);
    const {board, standings} = loaded?.key === key ? loaded : {};

    useEffect(() => {
        let isCurrent = true;
        (async () => {
            try {
                // So that the player's own result is there.
                await sendResults();
                const [results, stats] = await Promise.all([
                    day === undefined
                        ? fetchStandings(kind, order, player).then(standings => ({standings}))
                        : fetchLeaderboard(day, player).then(board => ({board})),
                    player && today !== undefined ? fetchStats(today, player) : undefined,
                ]);
                if (isCurrent) {
                    setLoaded({key, ...results, stats});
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
    }, [key, day, order, kind, today, player]);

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

    /** Show something else, which can work even if the last one didn't. */
    function show(change: () => void) {
        setMessage("");
        change();
    }

    async function join(name: string) {
        await joinLeaderboard(name);
        if ("kind" in shown) {
            // So that the next game already counts.
            await beginRanked(shown.kind, 0);
        }
    }

    const joinForm = (
        <>
            <p>
                Join to be ranked. That sends your name, and the result and moves of each game you finish: daily
                puzzles, starting with the latest, and free play, starting with your next new game, where skipping a
                game counts as not solving it. Everyone can see your name, results, and streak.
            </p>
            <NameForm initial="" label="Join" disabled={busy} onSubmit={name => change(() => join(name))} />
        </>
    );

    return (
        <>
            {!player && joinFirst && joinForm}
            {today !== undefined && (
                <div className="modes" role="group" aria-label="Period">
                    <button aria-pressed={day !== undefined} onClick={() => show(() => setDay(today))}>
                        By Day
                    </button>
                    <button aria-pressed={day === undefined} onClick={() => show(() => setDay(undefined))}>
                        All Time
                    </button>
                </div>
            )}
            {today !== undefined && day !== undefined ? (
                <DayPicker day={day} today={today} onChange={day => show(() => setDay(day))} />
            ) : (
                <div className="options">
                    {kind && (
                        <KindSelect
                            kind={kind}
                            kinds={loaded?.standings?.kinds ?? []}
                            onChange={kind => show(() => setKind(kind))}
                        />
                    )}
                    <OrderSelect order={order} onChange={order => show(() => setOrder(order))} />
                </div>
            )}
            {board && <DayResults board={board} />}
            {standings && (
                <StandingsTable standings={standings} order={order} noun={kind ? "games" : "daily puzzles"} />
            )}
            {!board && !standings && message === "" && <p>Loading...</p>}
            <p role="status">{message}</p>
            {player && "kind" in shown && !shown.isRanked && (
                <p>
                    The game you're playing now doesn't count here
                    {shown.kind.size < minRankedSize
                        ? `, since it's smaller than size ${minRankedSize}.`
                        : ", but new ones do while you're online."}
                </p>
            )}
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
                !joinFirst && joinForm
            )}
        </>
    );
};

/** The rankings, in a dialog. Nothing is sent or loaded until `open`. */
function useLeaderboard(shown: Shown, joinFirst: boolean) {
    const dialog = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    // Counted so that each time it's opened, it loads again.
    const [numOpened, setNumOpened] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    return {
        open() {
            setNumOpened(numOpened + 1);
            setIsOpen(true);
            dialog.current?.showModal();
        },
        dialog: (
            <dialog
                ref={dialog}
                className="history leaderboard"
                aria-labelledby={titleId}
                onClose={() => setIsOpen(false)}
            >
                <h2 id={titleId}>Leaderboard</h2>
                {isOpen && <Contents key={numOpened} shown={shown} joinFirst={joinFirst} />}
                <form method="dialog">
                    <button>Close</button>
                </form>
            </dialog>
        ),
    };
}

export const LeaderboardButton: FC<{shown: Shown}> = ({shown}) => {
    const {open, dialog} = useLeaderboard(shown, false);
    return (
        <>
            <button onClick={open}>Leaderboard</button>
            {dialog}
        </>
    );
};

/** Asks a player who has won to join, until they do or say no, since the button above the board is easy to miss. */
export const JoinPrompt: FC<{shown: Shown}> = ({shown}) => {
    const {open, dialog} = useLeaderboard(shown, true);
    const isAsking = useSyncExternalStore(onPlayerChange, shouldAskToJoin);
    return (
        <>
            {isAsking && (
                <div className="join">
                    <p>Want to see how you rank against other players?</p>
                    <button onClick={open}>Join the Leaderboard</button>
                    <button onClick={declineToJoin}>No Thanks</button>
                </div>
            )}
            {/* It stays open after joining. */}
            {dialog}
        </>
    );
};
