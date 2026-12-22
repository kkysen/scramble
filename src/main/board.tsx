import {
    type CSSProperties,
    type FC,
    type KeyboardEvent,
    type PointerEvent,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import {displayLetter, type Position} from "./letters";
import type {GameState} from "./rules";

interface Offset {
    readonly x: number;
    readonly y: number;
}

interface Drag {
    readonly from: Position;
    /** How far the letter has been dragged. */
    readonly offset: Offset;
    /** The letter it would be swapped with if it were dropped now. */
    readonly over: Position | undefined;
}

/** How many pixels a pointer moves before it's a drag, and not a tap. */
const dragThreshold = 8;

const swapDuration = 200;

function isSame(a: Position | undefined, b: Position): boolean {
    return a?.row === b.row && a.column === b.column;
}

function tileAt(board: HTMLElement, {row, column}: Position): HTMLElement | undefined {
    const tile = board.children[row]?.children[column];
    return tile instanceof HTMLElement ? tile : undefined;
}

/** The letter under a point, other than the dragged one, which is always there. */
function positionAt(board: HTMLElement, x: number, y: number, dragged: Position): Position | undefined {
    const elements = document.elementsFromPoint(x, y);
    for (const [row, word] of [...board.children].entries()) {
        for (const [column, tile] of [...word.children].entries()) {
            if (elements.includes(tile) && !isSame(dragged, {row, column})) {
                return {row, column};
            }
        }
    }
    return undefined;
}

/** Where an arrow key moves to from a letter, if anywhere. */
function moveFocus(key: string, {row, column}: Position, numRows: number): Position | undefined {
    switch (key) {
        case "ArrowLeft":
            return {row, column: Math.max(column - 1, 0)};
        case "ArrowRight":
            return {row, column: Math.min(column + 1, row)};
        case "ArrowUp":
            return row === 0 ? {row, column} : {row: row - 1, column: Math.min(column, row - 1)};
        case "ArrowDown":
            return {row: Math.min(row + 1, numRows - 1), column};
        case "Home":
            return {row, column: 0};
        case "End":
            return {row, column: row};
        default:
            return undefined;
    }
}

export const Board: FC<{
    game: GameState;
    isWord: (word: string) => boolean;
    won: boolean;
    onTap: (position: Position) => void;
    onSwap: (a: Position, b: Position) => void;
}> = ({game: {words, selected, lastSwap}, isWord, won, onTap, onSwap}) => {
    const board = useRef<HTMLDivElement>(null);
    const [drag, setDragState] = useState<Drag | undefined>();
    // The same, but up to date at once: a drop can come before the last move is rendered.
    const latestDrag = useRef<Drag | undefined>(undefined);
    // Where the pointer went down, until it goes up.
    const pressed = useRef<Offset | undefined>(undefined);
    // Browsers click at the end of a drag too, which isn't a tap.
    const ignoreClick = useRef(false);
    // How far the last swap's first letter was already dragged, so that it moves on from there.
    const dropped = useRef<Offset | undefined>(undefined);
    // Only one letter is in the tab order, and the arrow keys move between them.
    const [focused, setFocused] = useState<Position>({row: 0, column: 0});
    const tabStop = focused.row < words.length ? focused : {row: 0, column: 0};

    useLayoutEffect(() => {
        const start = dropped.current ?? {x: 0, y: 0};
        dropped.current = undefined;
        if (!lastSwap || !board.current || matchMedia("(prefers-reduced-motion: reduce)").matches) {
            return;
        }
        const [a, b] = lastSwap.map(position => board.current && tileAt(board.current, position));
        if (!a || !b) {
            return;
        }
        // The letters have already swapped, so start each one back where it came from.
        const x = b.offsetLeft - a.offsetLeft;
        const y = b.offsetTop - a.offsetTop;
        const slide = (tile: HTMLElement, from: Offset) =>
            tile.animate(
                [
                    {transform: `translate(${from.x}px, ${from.y}px)`, zIndex: 1},
                    {transform: "none", zIndex: 1},
                ],
                {
                    duration: swapDuration,
                    easing: "ease-out",
                },
            );
        slide(a, {x, y});
        slide(b, {x: start.x - x, y: start.y - y});
    }, [lastSwap]);

    function setDrag(drag: Drag | undefined) {
        latestDrag.current = drag;
        setDragState(drag);
    }

    function onPointerDown(event: PointerEvent) {
        ignoreClick.current = false;
        if (event.isPrimary && event.button === 0) {
            pressed.current = {x: event.clientX, y: event.clientY};
            // Keep getting its events once it leaves the letter, which can be before the first move.
            event.currentTarget.setPointerCapture(event.pointerId);
        }
    }

    function onPointerMove(event: PointerEvent, from: Position) {
        if (!pressed.current || !event.isPrimary || !board.current) {
            return;
        }
        const offset = {x: event.clientX - pressed.current.x, y: event.clientY - pressed.current.y};
        if (!latestDrag.current && Math.hypot(offset.x, offset.y) < dragThreshold) {
            return;
        }
        setDrag({from, offset, over: positionAt(board.current, event.clientX, event.clientY, from)});
    }

    function onPointerEnd(event: PointerEvent, drop: boolean) {
        if (!event.isPrimary) {
            return;
        }
        pressed.current = undefined;
        const drag = latestDrag.current;
        if (!drag) {
            return;
        }
        ignoreClick.current = true;
        setDrag(undefined);
        if (drop && drag.over) {
            dropped.current = drag.offset;
            onSwap(drag.from, drag.over);
        }
    }

    function onKeyDown(event: KeyboardEvent, position: Position) {
        if (event.ctrlKey || event.metaKey || event.altKey) {
            return;
        }
        if (event.key === "Escape" && selected) {
            // Tapping it again deselects it.
            onTap(selected);
            return;
        }
        const next = moveFocus(event.key, position, words.length);
        if (next && board.current) {
            event.preventDefault(); // or the page scrolls
            tileAt(board.current, next)?.focus();
        }
    }

    return (
        <div
            ref={board}
            className={won ? "board won" : "board"}
            role="group"
            aria-label="Board"
            style={{"--size": words.length} as CSSProperties}
        >
            {words.map((word, row) => {
                const solved = isWord(word);
                return (
                    <div
                        key={row}
                        className={solved ? "word solved" : "word"}
                        role="group"
                        aria-label={`Row ${row + 1}, ${solved ? "a word" : "not a word"}`}
                    >
                        {[...word].map((letter, column) => {
                            const position = {row, column};
                            const isDragged = isSame(drag?.from, position);
                            const isSelected = isSame(selected, position) || isDragged || isSame(drag?.over, position);
                            return (
                                <button
                                    key={column}
                                    className={isDragged ? "letter dragged" : "letter"}
                                    data-testid="letter"
                                    aria-label={`${displayLetter(letter)}, row ${row + 1}, letter ${column + 1}`}
                                    aria-pressed={isSelected}
                                    tabIndex={isSame(tabStop, position) ? 0 : -1}
                                    style={
                                        {
                                            "--index": row + column,
                                            ...(isDragged &&
                                                drag && {
                                                    transform: `translate(${drag.offset.x}px, ${drag.offset.y}px)`,
                                                }),
                                        } as CSSProperties
                                    }
                                    onFocus={() => setFocused(position)}
                                    onKeyDown={event => onKeyDown(event, position)}
                                    onPointerDown={onPointerDown}
                                    onPointerMove={event => onPointerMove(event, position)}
                                    onPointerUp={event => onPointerEnd(event, true)}
                                    onPointerCancel={event => onPointerEnd(event, false)}
                                    onClick={event => {
                                        // `detail` is 0 for clicks from a keyboard or a screen reader.
                                        if (!ignoreClick.current || event.detail === 0) {
                                            onTap(position);
                                        }
                                        ignoreClick.current = false;
                                    }}
                                >
                                    {displayLetter(letter)}
                                </button>
                            );
                        })}
                    </div>
                );
            })}
        </div>
    );
};
