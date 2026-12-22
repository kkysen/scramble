import type {FC} from "react";
import {describePlayer, type Standing, type Standings} from "./leaderboard";
import {countMoves} from "./rules";
import {Select} from "./select";
import {type BoardKind, isStandingsOrder, minRanked, type StandingsOrder, standingsOrders} from "./standings";
import {formatTime} from "./time";

function moves(numMoves: number | null): string {
    return numMoves === null ? "" : `${Math.round(numMoves * 10) / 10}`;
}

function time(time: number | null): string {
    return time === null ? "" : formatTime(time);
}

interface Column {
    readonly label: string;
    readonly describe: (standing: Standing) => string;
}

const played: Column = {label: "Played", describe: ({played}) => `${played}`};
const won: Column = {label: "Solved", describe: ({won}) => `${won}`};

interface OrderView {
    readonly label: string;
    readonly columns: readonly Column[];
    /** What it takes to be ranked. */
    readonly requirement: string;
}

const views: Readonly<Record<StandingsOrder, OrderView>> = {
    best: {
        label: "Best Score",
        columns: [
            {label: "Moves", describe: ({bestMoves}) => moves(bestMoves)},
            {label: "Time", describe: ({bestTime}) => time(bestTime)},
        ],
        requirement: "Solve one to be ranked.",
    },
    won: {label: "Most Solved", columns: [won, played], requirement: "Solve one to be ranked."},
    average: {
        label: "Best Average",
        columns: [
            {label: "Moves", describe: ({averageMoves}) => moves(averageMoves)},
            {label: "Time", describe: ({averageTime}) => time(averageTime)},
            won,
        ],
        requirement: `Solve ${minRanked} to be ranked.`,
    },
    winRate: {
        label: "Win Rate",
        columns: [
            // Rounded down, so that only winning every game is 100%.
            {label: "Rate", describe: ({won, played}) => `${Math.floor((100 * won) / played)}%`},
            won,
            played,
        ],
        requirement: `Play ${minRanked} to be ranked.`,
    },
};

export const OrderSelect: FC<{order: StandingsOrder; onChange: (order: StandingsOrder) => void}> = ({
    order,
    onChange,
}) => (
    <Select
        label="Sort by"
        options={standingsOrders.map(value => ({value, label: views[value].label}))}
        value={order}
        onChange={value => isStandingsOrder(value) && onChange(value)}
    />
);

function kindValue({lexicon, size}: BoardKind): string {
    return `${size} ${lexicon}`;
}

/** Choose from the kinds that have been played, and the one shown. */
export const KindSelect: FC<{kind: BoardKind; kinds: readonly BoardKind[]; onChange: (kind: BoardKind) => void}> = ({
    kind,
    kinds,
    onChange,
}) => {
    const all = kinds.some(other => kindValue(other) === kindValue(kind)) ? kinds : [kind, ...kinds];
    return (
        <Select
            label="Size and Lexicon"
            options={all.map(kind => ({value: kindValue(kind), label: `Size ${kind.size}, ${kind.lexicon}`}))}
            value={kindValue(kind)}
            onChange={value => {
                const chosen = all.find(kind => kindValue(kind) === value);
                if (chosen) {
                    onChange(chosen);
                }
            }}
        />
    );
};

function label({name, number}: Standing): string {
    return name === null || number === null ? "Hidden name" : describePlayer({name, number});
}

/** The all-time leaderboard of the daily puzzle, or of one kind of free play. */
export const StandingsTable: FC<{standings: Standings; order: StandingsOrder; noun: string}> = ({
    standings: {ranking, you, numPlayers, won, played},
    order,
    noun,
}) => {
    const {columns, requirement} = views[order];
    // The ranking stops at the best ones, so add the player's own row below them.
    const rows = you && you.rank !== null && !ranking.some(({id}) => id === you.id) ? [...ranking, you] : ranking;
    return (
        <>
            {rows.length === 0 ? (
                <p>No one is ranked yet.{!you && ` ${requirement}`}</p>
            ) : (
                <table>
                    <thead>
                        <tr>
                            <th scope="col">#</th>
                            <th scope="col">Player</th>
                            {columns.map(({label}) => (
                                <th key={label} scope="col">
                                    {label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(row => (
                            <tr key={row.id} className={row.id === you?.id ? "own" : undefined}>
                                <td>{row.rank}</td>
                                <td>
                                    {label(row.id === you?.id ? you : row)}
                                    {row.id === you?.id && <span className="visually-hidden"> (you)</span>}
                                </td>
                                {columns.map(({label, describe}) => (
                                    <td key={label}>{describe(row)}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            {you && you.rank === null && (
                <p>
                    You've solved {you.won} of {you.played}. {requirement}
                </p>
            )}
            {numPlayers > 0 && (
                <p>
                    {numPlayers} {numPlayers === 1 ? "player has" : "players have"} solved {won} of {played} {noun}
                    {you?.bestMoves != null && `. Your best is ${countMoves(you.bestMoves)}`}.
                </p>
            )}
        </>
    );
};
