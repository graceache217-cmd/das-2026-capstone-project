import { createDatabase } from "./connection.js";

const db = createDatabase();

function hasColumn(table, column) {
    return db.prepare(`PRAGMA table_info(${table})`)
        .all()
        .some((item) => item.name === column);
}

try {
    db.exec("BEGIN IMMEDIATE");

    if (!hasColumn("users", "password_hash")) {
        db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT");
    }

    if (!hasColumn("users", "role")) {
        db.exec(`
            ALTER TABLE users
            ADD COLUMN role TEXT NOT NULL DEFAULT 'attendee'
            CHECK (role IN ('attendee', 'organizer', 'staff'))
        `);
    }

    if (!hasColumn("events", "organizer_id")) {
        db.exec(`
            ALTER TABLE events
            ADD COLUMN organizer_id TEXT REFERENCES users(id)
        `);
    }

    if (!hasColumn("bookings", "expires_at")) {
    db.exec(`
        ALTER TABLE bookings
        ADD COLUMN expires_at TEXT
    `);
}

    db.exec("COMMIT");

    console.log("Build 7 database migration completed successfully.");
} catch (error) {
    db.exec("ROLLBACK");
    throw error;
} finally {
    db.close();
}