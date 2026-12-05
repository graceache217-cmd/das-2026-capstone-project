import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

const databasePath = path.resolve(
    currentDirectory,
    "../../data/event-ticketing.db"
);

export function createDatabase() {
    const db = new DatabaseSync(databasePath);

    db.exec("PRAGMA foreign_keys = ON");

    const schema = readFileSync(
        path.join(currentDirectory, "schema.sql"),
        "utf8"
    );

    db.exec(schema);

    return db;
}