import {Database as Sqlite} from "bun:sqlite";
import {readdirSync, readFileSync} from "node:fs";
import type {Database, SqlValue, Statement} from "./store";

class TestStatement implements Statement {
    constructor(
        readonly sqlite: Sqlite,
        readonly sql: string,
        readonly values: readonly SqlValue[] = [],
    ) {}

    bind(...values: SqlValue[]): TestStatement {
        return new TestStatement(this.sqlite, this.sql, values);
    }

    all(): unknown[] {
        return this.sqlite.query(this.sql).all(...this.values);
    }

    async first<Row>(): Promise<Row | null> {
        return (this.all()[0] ?? null) as Row | null;
    }
}

/** A new database in memory, with the real schema, that works like D1. */
export class TestDatabase implements Database {
    readonly sqlite = new Sqlite(":memory:", {strict: true});

    constructor() {
        // D1 always has this on.
        this.sqlite.run("PRAGMA foreign_keys = ON");
        const migrations = new URL("migrations/", import.meta.url);
        for (const name of readdirSync(migrations).sort()) {
            this.sqlite.run(readFileSync(new URL(name, migrations), "utf8"));
        }
    }

    prepare(sql: string): TestStatement {
        return new TestStatement(this.sqlite, sql);
    }

    async batch<Row>(statements: TestStatement[]): Promise<{results: Row[]}[]> {
        return this.sqlite.transaction(() => statements.map(statement => ({results: statement.all() as Row[]})))();
    }
}
