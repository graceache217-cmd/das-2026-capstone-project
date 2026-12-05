import test from "node:test";
import assert from "node:assert/strict";

import { createMemoryRepository } from "../repositories/memory.js";
import { createSeatService } from "../services/seatService.js";

test("releasing seats makes them available again", async () => {
    const repository = createMemoryRepository();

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

    const waitlistService = {
        async offerAvailableSeats() {
            return null;
        }
    };

    const seatService = createSeatService(repository, waitlistService);

    const tier = await seatService.releaseSeats("tier-1", 2);

    assert.equal(tier.available, 7);
});

test("releasing seats triggers a waitlist offer", async () => {
    const repository = createMemoryRepository();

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

    let offeredTierId = null;

    const waitlistService = {
        async offerAvailableSeats(tierId) {
            offeredTierId = tierId;
        }
    };

    const seatService = createSeatService(repository, waitlistService);

    await seatService.releaseSeats("tier-1", 1);

    assert.equal(offeredTierId, "tier-1");
});

test("invalid seat release is rejected", async () => {
    const repository = createMemoryRepository();

    const seatService = createSeatService(repository, {
        async offerAvailableSeats() {
            return null;
        }
    });

    await assert.rejects(
        seatService.releaseSeats("tier-1", 0),
        { code: "VALIDATION" }
    );
});