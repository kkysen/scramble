// Reads files out of Debian packages, without needing Debian.

const headerLength = 60;

/** The files in an `ar` archive, which is what a `.deb` is, by name. */
export function readAr(archive: Buffer): Map<string, Buffer> {
    const magic = "!<arch>\n";
    if (archive.toString("latin1", 0, magic.length) !== magic) {
        throw new Error("this isn't an `ar` archive");
    }
    const files = new Map<string, Buffer>();
    let start = magic.length;
    while (start + headerLength <= archive.length) {
        const header = archive.toString("latin1", start, start + headerLength);
        const name = header.slice(0, 16).trimEnd().replace(/\/$/, "");
        const size = Number(header.slice(48, 58));
        start += headerLength;
        files.set(name, archive.subarray(start, start + size));
        // Each file starts at an even position.
        start += size + (size % 2);
    }
    return files;
}

/** Most files are in UTF-8, but some old ones are still in Latin-1. */
export function decode(bytes: Uint8Array<ArrayBuffer>): string {
    try {
        return new TextDecoder("utf-8", {fatal: true}).decode(bytes);
    } catch {
        return new TextDecoder("latin1").decode(bytes);
    }
}

/** The text of the file at `path` in a `.deb`. */
export async function readDebFile(deb: Buffer, path: string): Promise<string> {
    const data = readAr(deb).get("data.tar.xz");
    if (!data) {
        throw new Error("this package has no `data.tar.xz`");
    }
    const tar = Bun.spawn(["tar", "--extract", "--xz", "--to-stdout", "--file", "-", path], {stdin: data});
    const text = decode(await new Response(tar.stdout).bytes());
    if ((await tar.exited) !== 0) {
        throw new Error(`${path} can't be read from the package`);
    }
    return text;
}
