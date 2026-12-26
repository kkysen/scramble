export type ErrorCode =
    | "bodyTooLarge"
    | "dayNotOpen"
    | "forbiddenOrigin"
    | "internal"
    | "invalidDay"
    | "invalidJson"
    | "invalidLexicon"
    | "invalidName"
    | "invalidNote"
    | "invalidNumber"
    | "invalidOrder"
    | "invalidReport"
    | "invalidResult"
    | "invalidSize"
    | "invalidWord"
    | "lexiconChanged"
    | "methodNotAllowed"
    | "missingSecret"
    | "notFound"
    | "tooManyRequests"
    | "unknownGame"
    | "unknownSecret"
    | "wrongResult";

/** An error to send to the client. The code never changes, but the message can. */
export class ApiError extends Error {
    constructor(
        readonly status: number,
        readonly code: ErrorCode,
        message: string,
    ) {
        super(message);
    }
}
