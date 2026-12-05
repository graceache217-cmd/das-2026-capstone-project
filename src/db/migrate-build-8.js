import { createDatabase } from "./connection.js";

const db = createDatabase();

function hasColumn(table, column) {
    return db.prepare(`PRAGMA table_info(${table})`)
        .all()
        .some(item => item.name === column);
}

try {
    db.exec("BEGIN IMMEDIATE");

    if (!hasColumn("bookings", "refunded_at")) {
        db.exec("ALTER TABLE bookings ADD COLUMN refunded_at TEXT");
    }

    if (!hasColumn("bookings", "refund_amount_cents")) {
        db.exec(
            "ALTER TABLE bookings ADD COLUMN refund_amount_cents INTEGER"
        );
    }

    db.exec("COMMIT");

    console.log("Build 8 database migration completed successfully.");
} catch (error) {
    db.exec("ROLLBACK");
    throw error;
} finally {
    db.close();
}