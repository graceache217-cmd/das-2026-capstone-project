import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createSQLiteRepository } from "../repositories/sqlite.js";
import { createBookingService } from "../services/bookingService.js";

function createTestDatabase() {
    const db = new DatabaseSync(":memory:");

    db.exec("PRAGMA foreign_keys = ON");

    db.exec(`
        CREATE TABLE users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE
        );

        CREATE TABLE events (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            city TEXT NOT NULL,
            venue TEXT NOT NULL,
            date TEXT NOT NULL,
            published INTEGER NOT NULL DEFAULT 0,
            tier_ids TEXT NOT NULL DEFAULT '[]'
        );

        CREATE TABLE ticket_tiers (
            id TEXT PRIMARY KEY,
            event_id TEXT NOT NULL,
            name TEXT NOT NULL,
            price_cents INTEGER NOT NULL,
            capacity INTEGER NOT NULL,
            sold INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (event_id) REFERENCES events(id),
            CHECK (sold >= 0 AND sold <= capacity)
        );

        CREATE TABLE bookings (
            id TEXT PRIMARY KEY,
            reference TEXT NOT NULL UNIQUE,
            user_id TEXT NOT NULL,
            event_id TEXT NOT NULL,
            tier_id TEXT NOT NULL,
            customer_name TEXT NOT NULL,
            quantity INTEGER NOT NULL,
            total_price_cents INTEGER NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            expires_at TEXT,
            paid_at TEXT,
            ticket_token TEXT,
            cancelled_at TEXT,
            refunded_at TEXT,
            refund_amount_cents INTEGER,
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (event_id) REFERENCES events(id),
            FOREIGN KEY (tier_id) REFERENCES ticket_tiers(id)
        );
    `);

    return db;
}

function seedTestDatabase(db) {
    db.prepare(`
        INSERT INTO users (id, name, email)
        VALUES (?, ?, ?)
    `).run("user-1", "Test Attendee", "test@example.com");

    db.prepare(`
        INSERT INTO events (
            id, title, city, venue, date, published, tier_ids
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
        "event-1",
        "Oversell Test Event",
        "Akure",
        "FUTA Hall",
        "2027-01-15",
        1,
        JSON.stringify(["tier-1"])        
    );

    db.prepare(`
        INSERT INTO ticket_tiers (
            id, event_id, name, price_cents, capacity, sold
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `).run("tier-1", "event-1", "Regular", 500000, 1, 0);
}

test("50 simultaneous bookings for one ticket allow exactly one success", async () => {
    const db = createTestDatabase();
    const repository = createSQLiteRepository(db);

    seedTestDatabase(db);

    const bookingService = createBookingService(repository, {
      async charge() {
        return { status: "succeeded" };
    }
}, {
    ticketSecret: "test-ticket-secret-at-least-32-characters"
});

    try {
        const attempts = Array.from({ length: 50 }, (_, index) =>
            bookingService.bookTickets({
                eventId: "event-1",
                tierId: "tier-1",
                quantity: 1,
                customerName: `Attendee ${index + 1}`
            }, "user-1")
        );

        const results = await Promise.allSettled(attempts);

        const successful = results.filter(
            (result) => result.status === "fulfilled"
        );

        const failed = results.filter(
            (result) => result.status === "rejected"
        );

        assert.equal(successful.length, 1);
        assert.equal(failed.length, 49);

        for (const result of failed) {
            assert.equal(result.reason.code, "SOLD_OUT");
        }

        const tier = db.prepare(
            "SELECT capacity, sold FROM ticket_tiers WHERE id = ?"
        ).get("tier-1");

        const bookings = db.prepare(
            "SELECT COUNT(*) AS total FROM bookings WHERE tier_id = ?"
        ).get("tier-1");

        assert.equal(tier.sold, 1);
        assert.equal(tier.capacity - tier.sold, 0);
        assert.equal(bookings.total, 1);
    } finally {
        repository.close();
    }
});