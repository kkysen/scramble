import {ApiError} from "./apiError";

const maxNameLength = 20;

/** Control, invisible, and unassigned characters, and the blank Braille pattern. */
const notAllowed = /[\p{C}\p{Default_Ignorable_Code_Point}\u2800]/u;

/** Tidy up a name, or throw if it can't be one. */
export function parseName(value: unknown): string {
    if (typeof value !== "string") {
        throw new ApiError(400, "invalidName", "the name must be text");
    }
    const name = value.normalize("NFC").replace(/\s+/gu, " ").trim();
    const {length} = [...name];
    if (length < 1 || length > maxNameLength) {
        throw new ApiError(400, "invalidName", `the name must have 1 to ${maxNameLength} characters`);
    }
    if (notAllowed.test(name)) {
        throw new ApiError(400, "invalidName", "the name has a character that can't be seen");
    }
    return name;
}
