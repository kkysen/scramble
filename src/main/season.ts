/** The board is in Christmas colors all December, in the user's own time zone. */
export function isChristmas(date: Date): boolean {
    return date.getMonth() === 11;
}
