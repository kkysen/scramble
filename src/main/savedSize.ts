const key = "scramble.size.saved";
const defaultSize = 4;

/** The size last chosen. A lexicon might not have words long enough for it. */
export function savedSize(): number {
    const size = Number(localStorage.getItem(key));
    return Number.isInteger(size) && size > 0 ? size : defaultSize;
}

export function saveSize(size: number) {
    localStorage.setItem(key, `${size}`);
}
