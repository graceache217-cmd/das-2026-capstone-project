import test from "node:test";
import assert from "node:assert/strict";

import { createMemoryRepository } from "../repositories/memory.js";
import { createWaitlistService } from "../services/waitlistService.js";
import { setClock, resetClock } from "../lib/clock.js";

const EVENT_ID = "event-1";
const TIER_ID = "tier-1";
const BASE_TIME = "2026-12-04T12:00:00.000Z";

async function setup() {
    const repository = createMemoryRepository();

    setClock(BASE_TIME);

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
        capacity: 2,
        available: 0
    });

    const bookingService = {
        async bookTickets(input, userId, options) {
            return {
                reference: "WAITLIST-BOOKING",
                userId,
                ...input,
                seatsAlreadyReserved: options.seatsAlreadyReserved
            };
        }
    };

    const service = createWaitlistService(repository, bookingService);

    return { repository, service };
}

test("joining a waitlist when seats remain returns NOT_SOLD_OUT", async () => {
    try {
        const { repository, service } = await setup();

        await repository.releaseTickets(TIER_ID, 1);

        await assert.rejects(
            service.join({
                eventId: EVENT_ID,
                tierId: TIER_ID,
                quantity: 1
            }, "attendee-A"),
            { code: "NOT_SOLD_OUT" }
        );
    } finally {
        resetClock();
    }
});

test("an attendee cannot join the same waitlist twice", async () => {
    try {
        const { service } = await setup();

        const input = {
            eventId: EVENT_ID,
            tierId: TIER_ID,
            quantity: 1
        };

        await service.join(input, "attendee-A");

        await assert.rejects(
            service.join(input, "attendee-A"),
            { code: "ALREADY_ON_WAITLIST" }
        );
    } finally {
        resetClock();
    }
});

test("the first attendee receives the offer and the seats are held", async () => {
    try {
        const { repository, service } = await setup();

        await service.join({
            eventId: EVENT_ID,
            tierId: TIER_ID,
            quantity: 1
        }, "attendee-A");

        await service.join({
            eventId: EVENT_ID,
            tierId: TIER_ID,
            quantity: 1
        }, "attendee-B");

        await repository.releaseTickets(TIER_ID, 1);

        const result = await service.offerAvailableSeats(TIER_ID);

        assert.ok(result);
        assert.equal(result.entry.userId, "attendee-A");
        assert.equal(result.entry.status, "offered");
        assert.equal(result.offer.status, "pending");

        const tier = await repository.getTier(TIER_ID);
        assert.equal(tier.available, 0);
    } finally {
        resetClock();
    }
});

test("an expired offer passes the held seat to the next attendee", async () => {
    try {
        const { repository, service } = await setup();

        await service.join({
            eventId: EVENT_ID,
            tierId: TIER_ID,
            quantity: 1
        }, "attendee-A");

        await service.join({
            eventId: EVENT_ID,
            tierId: TIER_ID,
            quantity: 1
        }, "attendee-B");

        await repository.releaseTickets(TIER_ID, 1);

        const firstOffer = await service.offerAvailableSeats(TIER_ID);

        assert.equal(firstOffer.entry.userId, "attendee-A");

        setClock("2026-12-04T12:16:00.000Z");

        const expired = await service.expireOffers();

        assert.deepEqual(expired, [firstOffer.offer.id]);

        const secondEntry = await repository.getWaitlistEntry(
            (await repository.findWaitlistEntry(TIER_ID, "attendee-B")).id
        );

        const secondOffer = await repository.getPendingWaitlistOffer(
            secondEntry.id
        );

        assert.equal(secondEntry.status, "offered");
        assert.ok(secondOffer);
        assert.equal(secondOffer.status, "pending");

        const tier = await repository.getTier(TIER_ID);
        assert.equal(tier.available, 0);
    } finally {
        resetClock();
    }
});

test("an attendee cannot accept an expired offer", async () => {
    try {
        const { repository, service } = await setup();

        await service.join({
            eventId: EVENT_ID,
            tierId: TIER_ID,
            quantity: 1
        }, "attendee-A");

        await service.join({
            eventId: EVENT_ID,
            tierId: TIER_ID,
            quantity: 1
        }, "attendee-B");

        await repository.releaseTickets(TIER_ID, 1);

        const firstOffer = await service.offerAvailableSeats(TIER_ID);

        setClock("2026-12-04T12:16:00.000Z");

        await assert.rejects(
            service.accept(firstOffer.offer.id, "attendee-A"),
            { code: "OFFER_EXPIRED" }
        );

        const firstEntry = await repository.getWaitlistEntry(
            firstOffer.entry.id
        );

        const secondEntry = await repository.findWaitlistEntry(
            TIER_ID,
            "attendee-B"
        );

        assert.equal(firstEntry.status, "expired");
        assert.equal(secondEntry.status, "offered");
    } finally {
        resetClock();
    }
});

test("an attendee can accept a valid offer and receive a booking", async () => {
    try {
        const { repository, service } = await setup();

        await service.join({
            eventId: EVENT_ID,
            tierId: TIER_ID,
            quantity: 1
        }, "attendee-A");

        await repository.releaseTickets(TIER_ID, 1);

        const offered = await service.offerAvailableSeats(TIER_ID);

        const booking = await service.accept(
            offered.offer.id,
            "attendee-A"
        );

         assert.equal(booking.booking.reference, "WAITLIST-BOOKING");
         assert.equal(booking.booking.userId, "attendee-A");
         assert.equal(booking.booking.seatsAlreadyReserved, true);
         assert.equal(booking.offer.status, "accepted");

        const entry = await repository.getWaitlistEntry(
            offered.entry.id
        );

        assert.equal(entry.status, "accepted");
    } finally {
        resetClock();
    }
});