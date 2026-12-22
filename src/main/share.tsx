import {type FC, useState} from "react";

/** Returns what to tell the player, if anything. */
async function share(text: string): Promise<string> {
    // Desktops can have a share menu too, but there it's easier to paste.
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({text})) {
        try {
            await navigator.share({text});
            return "";
        } catch (e) {
            if (e instanceof DOMException && e.name === "AbortError") {
                // The player closed the menu.
                return "";
            }
            console.warn(e);
        }
    }
    try {
        await navigator.clipboard.writeText(text);
        return "Copied.";
    } catch (e) {
        console.warn(e);
        return "Your browser didn't allow copying it.";
    }
}

/** A button to send `text` to others, or copy it. */
export const Share: FC<{text: string}> = ({text}) => {
    const [message, setMessage] = useState("");
    return (
        <>
            <button onClick={async () => setMessage(await share(text))}>Share</button>
            <span className="shared" role="status">
                {message}
            </span>
        </>
    );
};
