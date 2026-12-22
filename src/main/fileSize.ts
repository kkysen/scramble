const units = ["B", "KB", "MB", "GB", "TB"] as const;

/** Format a number of bytes in the largest unit that fits, with up to 2 decimals, like `575.6 KB`. */
export function fileSize(numBytes: number): string {
    let size = numBytes;
    for (const unit of units) {
        const rounded = Number(size.toFixed(unit === "B" ? 0 : 2));
        if (rounded < 1024) {
            return `${rounded} ${unit}`;
        }
        size /= 1024;
    }
    throw new RangeError(`${numBytes} bytes is too large to format`);
}
