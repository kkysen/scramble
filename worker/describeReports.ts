import {wiktionaryUrl} from "../src/main/wiktionary";

/** A row of `reportsQuery`. */
export interface ReportedWord {
    readonly lexicon: string;
    readonly word: string;
    readonly in_lexicon: number;
    readonly num_reports: number;
    /** A JSON array of the notes that aren't empty. */
    readonly notes: string;
}

export const reportsQuery = `
    SELECT lexicon, word, in_lexicon, count(*) AS num_reports,
        json_group_array(note) FILTER (WHERE note != '') AS notes
    FROM word_reports GROUP BY lexicon, word, in_lexicon
    ORDER BY num_reports DESC, lexicon, word`;

export function describeReports(reported: readonly ReportedWord[]): string {
    if (reported.length === 0) {
        return "No words have been reported.";
    }
    return reported
        .map(({lexicon, word, in_lexicon, num_reports, notes}) =>
            [
                `${num_reports}x ${word} (${lexicon}): ${in_lexicon ? "not a word?" : "should be a word?"}`,
                `    ${wiktionaryUrl(lexicon, word)}`,
                ...(JSON.parse(notes) as string[]).map(note => `    - ${note}`),
            ].join("\n"),
        )
        .join("\n\n");
}
