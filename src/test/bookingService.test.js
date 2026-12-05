import test from "node:test";
import assert from "node:assert/strict";

import { createMemoryRepository } from "../repositories/memory.js";
import { createBookingService } from "../services/bookingService.js";
import { createMockPaymentGateway } from "../lib/mockPaymentGateway.js";
import { setClock, resetClock } from "../lib/clock.js";

const USER_ID = "attendee-1";
const EVENT_ID = "event-1";
const TIER_ID = "tier-1";

async function createPaidBooking(eventDaysAway, options = {}) {
    const repository = createMemoryRepository();
    const paymentGateway = options.paymentGateway ?? createMockPaymentGateway();

    const currentTime = new Date("2026-12-04T12:00:00.000Z");

    setClock(currentTime);

    const eventDate = new Date(
        currentTime.getTime() + eventDaysAway * 24 * 60 * 60 * 1000
    );

    await repository.saveEvent({
        id: EVENT_ID,
        title: "Test Event",
        city: "Akure",
        venue: "FUTA Hall",
        date: eventDate.toISOString(),
        published: true,
        tierIds: [TIER_ID]
    });

    await repository.saveTier({
        id: TIER_ID,
        eventId: EVENT_ID,
        name: "Regular",
        priceCents: 10000,
        capacity: 10,
        available: 10
    });

    const service = createBookingService(repository, paymentGateway, {
    ticketSecret: "test-ticket-secret-at-least-32-characters"
});

    const booking = await service.bookTickets({
        eventId: EVENT_ID,
        tierId: TIER_ID,
        quantity: 2,
        customerName: "Test Attendee"
    }, USER_ID);

    await service.pay(booking.reference, USER_ID);

    return { repository, service, booking, paymentGateway };
}

test("cancelling 10 days before an event gives a 100% refund", async () => {
    try {
        const { repository, service, booking } = await createPaidBooking(10);

        const cancelled = await service.cancel(booking.reference, USER_ID);

        assert.equal(cancelled.status, "cancelled");
        assert.equal(cancelled.refundAmountCents, 20000);
        assert.ok(cancelled.refundedAt);

        const tier = await repository.getTier(TIER_ID);
        assert.equal(tier.available, 10);
    } finally {
        resetClock();
    }
});

test("cancelling 3 days before an event gives a 50% refund", async () => {
    try {
        const { repository, service, booking } = await createPaidBooking(3);

        const cancelled = await service.cancel(booking.reference, USER_ID);

        assert.equal(cancelled.status, "cancelled");
        assert.equal(cancelled.refundAmountCents, 10000);

        const tier = await repository.getTier(TIER_ID);
        assert.equal(tier.available, 10);
    } finally {
        resetClock();
    }
});

test("cancelling 1 day before an event gives no refund", async () => {
    try {
        const { repository, service, booking } = await createPaidBooking(1);

        const cancelled = await service.cancel(booking.reference, USER_ID);

        assert.equal(cancelled.status, "cancelled");
        assert.equal(cancelled.refundAmountCents, 0);

        const tier = await repository.getTier(TIER_ID);
        assert.equal(tier.available, 10);
    } finally {
        resetClock();
    }
});

test("a booking cannot be cancelled twice or release seats twice", async () => {
    try {
        const { repository, service, booking } = await createPaidBooking(10);

        await service.cancel(booking.reference, USER_ID);

        await assert.rejects(
            service.cancel(booking.reference, USER_ID),
            { code: "INVALID_TRANSITION" }
        );

        const tier = await repository.getTier(TIER_ID);
        assert.equal(tier.available, 10);
    } finally {
        resetClock();
    }
});

test("a failed refund leaves the booking paid and seats reserved", async () => {
    try {
        const failingGateway = {
            async charge() {
                return { status: "succeeded" };
            },
            async refund() {
                return { status: "failed" };
            }
        };

        const { repository, service, booking } =
            await createPaidBooking(10, {
                paymentGateway: failingGateway
            });

        await assert.rejects(
            service.cancel(booking.reference, USER_ID),
            { code: "REFUND_FAILED" }
        );

        const savedBooking = await repository.getBooking(booking.reference);
        const tier = await repository.getTier(TIER_ID);

        assert.equal(savedBooking.status, "paid");
        assert.equal(tier.available, 8);
    } finally {
        resetClock();
    }
});

test("an expired pending booking cannot be paid", async () => {
    try {
        const repository = createMemoryRepository();

        const currentTime = new Date("2026-12-04T12:00:00.000Z");
        setClock(currentTime);

        await repository.saveEvent({
            id: EVENT_ID,
            title: "Test Event",
            city: "Akure",
            venue: "FUTA Hall",
            date: "2026-12-20T12:00:00.000Z",
            published: true,
            tierIds: [TIER_ID]
        });

        await repository.saveTier({
            id: TIER_ID,
            eventId: EVENT_ID,
            name: "Regular",
            priceCents: 10000,
            capacity: 10,
            available: 10
        });

        let chargeCalled = false;

        const paymentGateway = {
            async charge() {
                chargeCalled = true;
                return { status: "succeeded" };
            }
        };

        const service = createBookingService(repository, paymentGateway);

        const booking = await service.bookTickets({
            eventId: EVENT_ID,
            tierId: TIER_ID,
            quantity: 1,
            customerName: "Test Attendee"
        }, USER_ID);

        setClock("2026-12-04T12:11:00.000Z");

        await assert.rejects(
            service.pay(booking.reference, USER_ID),
            { code: "BOOKING_EXPIRED" }
        );

        assert.equal(chargeCalled, false);
    } finally {
        resetClock();
    }
});