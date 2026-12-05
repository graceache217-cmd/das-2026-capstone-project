import test from "node:test";
import assert from "node:assert/strict";
import { createCheckInService } from "../services/checkInService.js";
import { signTicketToken } from "../lib/ticketToken.js";

const SECRET = "test-ticket-secret-at-least-32-characters";

function setupBooking(status = "paid", eventId = "event-1") {
    const booking = {
        reference: "BOOKING-001",
        eventId,
        status,
        checkedInAt: null
    };

    const repository = {
        async checkInBookingAtomic(reference, requestedEventId, checkedInAt) {
            if (
                reference !== booking.reference ||
                requestedEventId !== booking.eventId ||
                booking.status !== "paid"
            ) {
                return null;
            }

            booking.status = "checked_in";
            booking.checkedInAt = checkedInAt;

            return { ...booking };
        },

        async getBooking(reference) {
            return reference === booking.reference
                ? { ...booking }
                : null;
        }
    };

    const service = createCheckInService(repository, {
        ticketSecret: SECRET
    });

    const token = signTicketToken("BOOKING-001", {
        secret: SECRET,
        issuedAt: 100
    });

    return { service, token, booking };
}

test("a valid paid ticket can be checked in", async () => {
    const { service, token } = setupBooking();

    const result = await service.checkIn({
        token,
        eventId: "event-1"
    });

    assert.equal(result.status, "checked_in");
    assert.equal(result.reference, "BOOKING-001");
    assert.ok(result.checkedInAt);
});

test("a forged ticket token is rejected", async () => {
    const { service, token } = setupBooking();
    const [payload, signature] = token.split(".");
    const forgedToken = `${payload}.${signature}x`;

    await assert.rejects(
        service.checkIn({
            token: forgedToken,
            eventId: "event-1"
        }),
        error => error.code === "INVALID"
    );
});

test("a ticket cannot be checked in twice", async () => {
    const { service, token, booking } = setupBooking();

    booking.status = "checked_in";
    booking.checkedInAt = "2026-12-05T10:00:00.000Z";

    await assert.rejects(
        service.checkIn({
            token,
            eventId: "event-1"
        }),
        error => error.code === "ALREADY_CHECKED_IN"
    );
});

test("a ticket belonging to another event is rejected", async () => {
    const { service, token } = setupBooking("paid", "event-2");

    await assert.rejects(
        service.checkIn({
            token,
            eventId: "event-1"
        }),
        error => error.code === "FORBIDDEN"
    );
});

test("a cancelled booking cannot be checked in", async () => {
    const { service, token } = setupBooking("cancelled");

    await assert.rejects(
        service.checkIn({
            token,
            eventId: "event-1"
        }),
        error => error.code === "INVALID_STATE"
    );
});