import type {FC} from "react";
import {displayLetter, type Position} from "./letters";
import type {GameState} from "./rules";

const Letter: FC<{
    letter: string;
    selected: boolean;
    setSelected: () => void;
    isWord: boolean;
    boardSize: number;
}> = ({letter, selected, setSelected, isWord, boardSize}) => {
    const size = ((): ((n: number) => number) => {
        // we want to pin these two scales and adjust in-between
        // use point-slope form to calculate scale
        interface Point {
            readonly boardSize: number;
            readonly scale: number;
        }

        const a: Point = {boardSize: 5, scale: 1};
        const b: Point = {boardSize: 25, scale: 2};
        const slope = (a.scale - b.scale) / (a.boardSize - b.boardSize);
        const scale = slope * (boardSize - a.boardSize) + a.scale;
        return n => (n / scale) * 1.5;
    })();

    return (
        <div
            data-testid="letter"
            onClick={setSelected}
            style={{
                backgroundColor: selected ? "yellow" : isWord ? "#13E049" : "white",
                color: selected ? "black" : isWord ? "red" : "black",
                padding: `${size(1)}%`,
                margin: `${size(0.2)}%`,
                width: `${size(3)}%`,
                fontSize: `${size(3)}vw`,
                borderWidth: `${size(1)}vw`,
                borderStyle: selected ? "inset" : "outset",
                borderRadius: isWord ? `${size(2)}vw` : 0,
                textAlign: "center",
            }}
        >
            {letter}
        </div>
    );
};

const Word: FC<{
    word: string;
    isWord: boolean;
    selectedIndex: number | undefined;
    setSelectedIndex: (index: number) => void;
    boardSize: number;
}> = ({word, isWord, selectedIndex, setSelectedIndex, boardSize}) => {
    return (
        <div
            style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                alignContent: "center",
                fontWeight: isWord ? "bold" : "normal",
            }}
        >
            {[...word].map((letter, i) => (
                <Letter
                    key={i}
                    letter={displayLetter(letter)}
                    selected={selectedIndex === i}
                    setSelected={() => setSelectedIndex(i)}
                    isWord={isWord}
                    boardSize={boardSize}
                />
            ))}
        </div>
    );
};

export const Board: FC<{
    game: GameState;
    isWord: (word: string) => boolean;
    onTap: (position: Position) => void;
}> = ({game: {words, selected}, isWord, onTap}) => {
    return (
        <div>
            {words.map((word, row) => (
                <Word
                    key={row}
                    word={word}
                    isWord={isWord(word)}
                    selectedIndex={selected?.row === row ? selected.column : undefined}
                    setSelectedIndex={column => onTap({row, column})}
                    boardSize={words.length}
                />
            ))}
        </div>
    );
};
