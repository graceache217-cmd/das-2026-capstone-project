import { createDatabase } from "../src/db/connection.js";
import { createSQLiteRepository } from "../src/repositories/sqlite.js";
import { createBookingService } from "../src/services/bookingService.js";

const db = createDatabase();
const repository = createSQLiteRepository();
db.prepare(`
    DELETE FROM bookings
    WHERE tier_id = ?
`).run("seed-tier-1");

db.prepare(`
    UPDATE ticket_tiers
    SET sold = 0
    WHERE id = ?
`).run("seed-tier-1");

const bookingService = createBookingService(repository, {
    async charge() {
        return { status: "succeeded" };
    }
});

const attempts = Array.from({ length: 50 }, (_, index) =>
    bookingService.bookTickets(
        {
            eventId: "seed-event-1",
            tierId: "seed-tier-1",
            quantity: 1,
            customerName: `Attendee ${index + 1}`
        },
        "demo-user-1"
    )
);

const results = await Promise.allSettled(attempts);

const successful = results.filter(
    (result) => result.status === "fulfilled"
);

const failed = results.filter(
    (result) => result.status === "rejected"
);

console.log("Total attempts:", results.length);
console.log("Successful bookings:", successful.length);
console.log("Failed bookings:", failed.length);

const ticket = db.prepare(`
    SELECT capacity, sold
    FROM ticket_tiers
    WHERE id = ?
`).get("seed-tier-1");

console.log("Ticket capacity:", ticket.capacity);
console.log("Tickets recorded as sold:", ticket.sold);
console.log("Tickets remaining:", ticket.capacity - ticket.sold);

repository.close();
db.close();