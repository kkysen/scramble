import {type FC, type RefObject, useState} from "react";
import {LeaderboardError, request} from "./leaderboard";
import {displayWord} from "./letters";
import type {Lexicon} from "./lexicon";
import {maxNoteLength, parseWord, type WordReport} from "./wordReport";

/** Returns what to tell the player. */
async function send(report: WordReport): Promise<{readonly isSent: boolean; readonly message: string}> {
    try {
        await request("POST", "/words/reports", undefined, report);
        return {isSent: true, message: `Thanks for reporting ${displayWord(report.word)}!`};
    } catch (e) {
        console.warn(e);
        const code = e instanceof LeaderboardError ? e.code : undefined;
        switch (code) {
            case "tooManyRequests":
                return {isSent: false, message: "That's a lot of reports. Try again in a minute."};
            case "lexiconChanged":
                return {isSent: false, message: "The lexicon has changed. Reload the page to get the new one."};
            default:
                return {isSent: false, message: "The report couldn't be sent. Try again later."};
        }
    }
}

/** Reports a word that the lexicon has and shouldn't, or the other way around, whichever it can be. */
export const ReportWord: FC<{
    lexicon: Lexicon;
    /** What is typed in as the word. */
    text: string;
    setText: (text: string) => void;
    noteInput: RefObject<HTMLInputElement | null>;
}> = ({lexicon, text, setText, noteInput}) => {
    const [note, setNote] = useState("");
    const [isSending, setIsSending] = useState(false);
    const [message, setMessage] = useState("");
    const word = parseWord(text);
    const isInLexicon = word !== undefined && lexicon.checkWord(word);

    function describe(): string {
        if (word === undefined) {
            return text.trim() === "" ? message : "Words can only have letters.";
        }
        return message || `${displayWord(word)} is${isInLexicon ? "" : "n't"} in the lexicon.`;
    }

    return (
        <form
            className="report"
            onSubmit={async event => {
                event.preventDefault();
                if (word === undefined || isSending) {
                    return;
                }
                setIsSending(true);
                const {isSent, message} = await send({lexicon: lexicon.name, word, isInLexicon, note});
                setIsSending(false);
                setMessage(message);
                if (isSent) {
                    setText("");
                    setNote("");
                }
            }}
        >
            <label>
                Word
                <input
                    value={text}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    onChange={event => {
                        setText(event.target.value);
                        setMessage("");
                    }}
                />
            </label>
            <label>
                {isInLexicon ? "Why isn't it a word? (optional)" : "What does it mean, or where is it used? (optional)"}
                <input
                    ref={noteInput}
                    value={note}
                    maxLength={maxNoteLength}
                    autoComplete="off"
                    onChange={event => setNote(event.target.value)}
                />
            </label>
            <p role="status">{describe()}</p>
            <button disabled={word === undefined || isSending}>
                {isInLexicon ? "Report as Not a Word" : "Suggest as a Word"}
            </button>
        </form>
    );
};
