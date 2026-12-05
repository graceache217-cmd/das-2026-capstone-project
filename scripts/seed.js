import { createDatabase } from "../src/db/connection.js";

const db = createDatabase();
db.prepare(`
    INSERT OR IGNORE INTO users (id, name, email)
    VALUES (?, ?, ?)
    `).run(
    "demo-user-1",
    "Demo Attendee",
    "demo@example.com"
); 

db.prepare(`
    INSERT OR IGNORE INTO events (
        id, title, city, venue, date, published, tier_ids
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
`).run(
    "seed-event-1",
    "Build 5 Test Event",
    "Akure",
    "FUTA Hall",
    "2027-01-15",
    1,
    JSON.stringify(["seed-tier-1"])
);
db.prepare(`
    INSERT OR IGNORE INTO ticket_tiers (
        id, event_id, name, price_cents, capacity, sold
    )
    VALUES (?, ?, ?, ?, ?, ?)
`).run(
    "seed-tier-1",
    "seed-event-1",
    "Regular",
    500000,
    1,
    0
);    
db.close();