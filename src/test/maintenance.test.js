import test from "node:test";
import assert from "node:assert/strict";

import { createMemoryRepository } from "../repositories/memory.js";
import { createSeatService } from "../services/seatService.js";
import { createMaintenanceJob } from "../jobs/maintenance.js";
import { setClock, resetClock } from "../lib/clock.js";

const BASE_TIME = "2026-12-04T12:00:00.000Z";

async function setup() {
    const repository = createMemoryRepository();

    setClock(BASE_TIME);

    await repository.saveEvent({
        id: "event-1",
        title: "Test Event",
        city: "Akure",
        venue: "FUTA Hall",
        date: "2026-12-20",
        published: true,
        tierIds: ["tier-1"]
    });

    await repository.saveTier({
        id: "tier-1",
        eventId: "event-1",
        name: "Regular",
        priceCents: 10000,
        capacity: 10,
        available: 5
    });

    const waitlistCalls = [];

    const waitlistService = {
        async offerAvailableSeats(tierId) {
            waitlistCalls.push(tierId);
            return null;
        },
        async expireOffers() {
            return ["offer-1"];
        }
    };

    const seatService = createSeatService(
        repository,
        waitlistService
    );

    const job = createMaintenanceJob(
        repository,
        seatService,
        waitlistService
    );

    return { repository, job, waitlistCalls };
}

test("maintenance expires an overdue pending booking and releases seats", async () => {
    try {
        const { repository, job, waitlistCalls } = await setup();

        await repository.saveBooking({
            id: "booking-1",
            reference: "REF-1",
            eventId: "event-1",
            tierId: "tier-1",
            userId: "user-1",
            quantity: 2,
            totalPriceCents: 20000,
            status: "pending",
            expiresAt: "2026-12-04T11:50:00.000Z"
        });

        const result = await job.run();

        const booking = await repository.getBooking("REF-1");
        const tier = await repository.getTier("tier-1");

        assert.equal(booking.status, "cancelled");
        assert.equal(tier.available, 7);
        assert.deepEqual(result.expiredBookings, ["REF-1"]);
        assert.deepEqual(waitlistCalls, ["tier-1"]);
    } finally {
        resetClock();
    }
});

test("maintenance does not expire a booking whose hold time has not passed", async () => {
    try {
        const { repository, job } = await setup();

        await repository.saveBooking({
            id: "booking-2",
            reference: "REF-2",
            eventId: "event-1",
            tierId: "tier-1",
            userId: "user-2",
            quantity: 1,
            totalPriceCents: 10000,
            status: "pending",
            expiresAt: "2026-12-04T12:10:00.000Z"
        });

        const result = await job.run();

        const booking = await repository.getBooking("REF-2");
        const tier = await repository.getTier("tier-1");

        assert.equal(booking.status, "pending");
        assert.equal(tier.available, 5);
        assert.deepEqual(result.expiredBookings, []);
    } finally {
        resetClock();
    }
});

test("maintenance does not expire paid bookings", async () => {
    try {
        const { repository, job } = await setup();

        await repository.saveBooking({
            id: "booking-3",
            reference: "REF-3",
            eventId: "event-1",
            tierId: "tier-1",
            userId: "user-3",
            quantity: 1,
            totalPriceCents: 10000,
            status: "paid",
            expiresAt: "2026-12-04T11:00:00.000Z"
        });

        const result = await job.run();

        const booking = await repository.getBooking("REF-3");
        const tier = await repository.getTier("tier-1");

        assert.equal(booking.status, "paid");
        assert.equal(tier.available, 5);
        assert.deepEqual(result.expiredBookings, []);
    } finally {
        resetClock();
    }
});

test("running maintenance twice does not release the same seats twice", async () => {
    try {
        const { repository, job } = await setup();

        await repository.saveBooking({
            id: "booking-4",
            reference: "REF-4",
            eventId: "event-1",
            tierId: "tier-1",
            userId: "user-4",
            quantity: 2,
            totalPriceCents: 20000,
            status: "pending",
            expiresAt: "2026-12-04T11:50:00.000Z"
        });

        await job.run();
        await job.run();

        const tier = await repository.getTier("tier-1");

        assert.equal(tier.available, 7);
    } finally {
        resetClock();
    }
});

test("maintenance also expires overdue waitlist offers", async () => {
    try {
        const { job } = await setup();

        const result = await job.run();

        assert.deepEqual(result.expiredOffers, ["offer-1"]);
    } finally {
        resetClock();
    }
});