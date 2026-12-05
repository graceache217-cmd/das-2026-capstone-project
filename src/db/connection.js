import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

const databasePath = path.resolve(
    currentDirectory,
    "../../data/event-ticketing.db"
);

mkdirSync(path.dirname(databasePath), { recursive: true });

export function createDatabase() {
    const db = new DatabaseSync(databasePath);

    db.exec("PRAGMA foreign_keys = ON");

    const schema = readFileSync(
        path.join(currentDirectory, "schema.sql"),
        "utf8"
    );

    db.exec(schema);

    const bookingColumns = db.prepare(
        "PRAGMA table_info(bookings)"
    ).all();

    const hasTicketToken = bookingColumns.some(
        column => column.name === "ticket_token"
    );

    if (!hasTicketToken) {
        db.exec("ALTER TABLE bookings ADD COLUMN ticket_token TEXT");
    }

    const hasExpiresAt = bookingColumns.some(
    column => column.name === "expires_at"
);

if (!hasExpiresAt) {
    db.exec("ALTER TABLE bookings ADD COLUMN expires_at TEXT");
}
const hasCheckedInAt = bookingColumns.some(
    column => column.name === "checked_in_at"
);

if (!hasCheckedInAt) {
    db.exec("ALTER TABLE bookings ADD COLUMN checked_in_at TEXT");
}

    const userColumns = db.prepare(
    "PRAGMA table_info(users)"
).all();

const hasPasswordHash = userColumns.some(
    column => column.name === "password_hash"
);

if (!hasPasswordHash) {
    db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT");
}

const hasRole = userColumns.some(
    column => column.name === "role"
);

if (!hasRole) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'attendee'");
}

const eventColumns = db.prepare(
    "PRAGMA table_info(events)"
).all();

const hasOrganizerId = eventColumns.some(
    column => column.name === "organizer_id"
);

if (!hasOrganizerId) {
    db.exec("ALTER TABLE events ADD COLUMN organizer_id TEXT");
}

    return db;
}
