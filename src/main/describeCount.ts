import type {Answer} from "./solver";

const superscripts = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** An estimate, without more digits than it's sure of. */
function describeEstimate(count: number): string {
    if (count >= 1e15) {
        // There's no short word for these that everyone knows.
        const [digit, exponent = ""] = count.toExponential(0).split("e+");
        const power = `10${[...exponent].map(e => superscripts[Number(e)]).join("")}`;
        return digit === "1" ? power : `${digit} × ${power}`;
    }
    return count.toLocaleString("en-US", {
        maximumSignificantDigits: 2,
        ...(count >= 1e6 && {notation: "compact", compactDisplay: "long"}),
    });
}

/** How many solutions there are, and how sure that is. */
export function describeCount({numSolutions, countedAll, isEstimate}: Answer): string {
    if (isEstimate) {
        return `About ${describeEstimate(numSolutions)} solutions`;
    }
    const count = `${numSolutions.toLocaleString()} ${numSolutions === 1 ? "solution" : "solutions"}`;
    return countedAll ? count : `At least ${count}`;
}
