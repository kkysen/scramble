/** 256 random bits, which is all that proves who a player is. */
export function makeSecret(): string {
    return crypto.getRandomValues(new Uint8Array(32)).toBase64({alphabet: "base64url", omitPadding: true});
}

/** Only this is stored. The secret is too random to guess, so it doesn't need a slow hash. */
export async function hashSecret(secret: string): Promise<string> {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
    return new Uint8Array(hash).toHex();
}
