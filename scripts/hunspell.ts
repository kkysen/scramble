// Lists every word that a Hunspell dictionary makes from its stems, its prefixes, and its suffixes.
// It leaves out compounds, since there is no end to them.

interface Rule {
    readonly strip: string;
    readonly add: string;
    readonly condition: RegExp;
    /** The flags of the affixes that can be added on top. */
    readonly flags: readonly string[];
}

interface Affix {
    readonly isPrefix: boolean;
    /** Whether it can be used along with an affix on the other end. */
    readonly crosses: boolean;
    readonly rules: Rule[];
}

interface Form {
    readonly word: string;
    readonly flags: readonly string[];
    readonly crosses: boolean;
}

function flagSplitter(format: string | undefined, aliases: readonly string[]): (flags: string) => readonly string[] {
    const split = (flags: string) => {
        switch (format) {
            case "num":
                return flags.split(",");
            case "long":
                return flags.match(/../gsu) ?? [];
            default:
                return [...flags];
        }
    };
    return flags => (flags === "" ? [] : split(aliases[Number(flags) - 1] ?? flags));
}

/** A condition is like a regular expression, but `-` in brackets means only itself. */
function conditionOf(condition: string, isPrefix: boolean): RegExp {
    const escaped = condition.replace(/\[.*?\]/g, letters => letters.replaceAll("-", "\\-"));
    return new RegExp(isPrefix ? `^${escaped}` : `${escaped}$`, "v");
}

function apply({isPrefix, crosses, rules}: Affix, word: string): Form[] {
    return rules
        .filter(({strip, condition}) => {
            return (isPrefix ? word.startsWith(strip) : word.endsWith(strip)) && condition.test(word);
        })
        .map(({strip, add, flags}) => ({
            word: isPrefix ? add + word.slice(strip.length) : word.slice(0, word.length - strip.length) + add,
            flags,
            crosses,
        }));
}

/** All the words of a dictionary, from the text of its `.aff` and `.dic` files. */
export function hunspellWords(aff: string, dic: string): Set<string> {
    const lines = aff
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .map(line => line.trim().split(/\s+/));
    const option = (name: string) => lines.find(([key]) => key === name)?.[1];
    // The first `AF` line only counts the others.
    const aliases = lines
        .filter(([key]) => key === "AF")
        .slice(1)
        .map(([, flags]) => flags ?? "");
    const flagsOf = flagSplitter(option("FLAG"), aliases);
    const needAffix = option("NEEDAFFIX");
    const onlyInCompound = option("ONLYINCOMPOUND");
    const forbidden = option("FORBIDDENWORD");
    const has = (flags: readonly string[], flag: string | undefined) => flag !== undefined && flags.includes(flag);

    const affixes = new Map<string, Affix>();
    for (const [kind, flag, third, fourth, condition = "."] of lines) {
        if ((kind !== "PFX" && kind !== "SFX") || flag === undefined || third === undefined || fourth === undefined) {
            continue;
        }
        const isPrefix = kind === "PFX";
        // A flag can have both prefixes and suffixes.
        const key = `${kind} ${flag}`;
        const affix = affixes.get(key);
        if (affix === undefined) {
            affixes.set(key, {isPrefix, crosses: third === "Y", rules: []});
            continue;
        }
        const [add = "", flags = ""] = fourth.split("/");
        affix.rules.push({
            strip: third === "0" ? "" : third,
            add: add === "0" ? "" : add,
            condition: conditionOf(condition, isPrefix),
            flags: flagsOf(flags),
        });
    }

    const applyAll = (kind: "PFX" | "SFX", {word, flags}: Form): Form[] =>
        flags.flatMap(flag => {
            const affix = affixes.get(`${kind} ${flag}`);
            return affix ? apply(affix, word) : [];
        });

    const words = new Set<string>();
    const forbiddenWords = new Set<string>();
    const add = ({word, flags}: Form) => {
        if (!has(flags, needAffix) && !has(flags, onlyInCompound)) {
            words.add(word);
        }
    };
    for (const line of dic.split(/\r?\n/).slice(1)) {
        // What follows the first space or tab describes the word.
        const [entry = ""] = line.split(/\s/, 1);
        const slash = entry.indexOf("/", 1);
        const word = slash === -1 ? entry : entry.slice(0, slash);
        const flags = slash === -1 ? [] : flagsOf(entry.slice(slash + 1));
        if (word === "") {
            continue;
        }
        if (has(flags, forbidden)) {
            forbiddenWords.add(word);
            continue;
        }
        if (has(flags, onlyInCompound)) {
            continue;
        }
        const stem: Form = {word, flags, crosses: true};
        const once = applyAll("SFX", stem);
        // Hunspell allows a suffix on top of a suffix, but no more.
        const twice = once.flatMap(form =>
            applyAll("SFX", form).map(e => ({...e, crosses: form.crosses && e.crosses})),
        );
        add(stem);
        once.forEach(add);
        twice.forEach(add);
        for (const prefixed of applyAll("PFX", stem)) {
            add(prefixed);
            applyAll("SFX", prefixed).forEach(add);
        }
        for (const form of [...once, ...twice]) {
            // The prefixes of the stem, if both cross, and the ones that the suffix itself allows.
            if (form.crosses) {
                applyAll("PFX", {...form, flags: stem.flags})
                    .filter(({crosses}) => crosses)
                    .forEach(add);
            }
            applyAll("PFX", form).forEach(add);
        }
    }
    forbiddenWords.forEach(word => words.delete(word));
    return words;
}
