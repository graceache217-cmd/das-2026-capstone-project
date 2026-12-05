import test from "node:test";
import assert from "node:assert/strict";

import { DomainError } from "../errors.js";

import {
    createStore,
    createEvent,
    addTier,
    publishEvent,
    unpublishEvent,
    bookTickets
} from "../inventory.js";

// Helper for checking DomainError codes.
function expectDomainError(action, expectedCode) {
    assert.throws(action, (error) => {
        assert.ok(error instanceof DomainError);
        assert.equal(error.code, expectedCode);
        return true;
    });
}

// Create a fresh event and store for each test.
function setupEvent() {
    const store = createStore();

    const event = createEvent(store, {
        title: "Tech Conference",
        city: "Lagos",
        venue: "Conference Centre",
        date: "2026-12-20"
    });

    const tier = addTier(store, event.id, {
        name: "General",
        priceCents: 500000,
        capacity: 100
    });

    return { store, event, tier };
}

// S02: EVENT CREATION

test("creates an event as a draft", () => {
    const store = createStore();

    const event = createEvent(store, {
        title: "Music Festival",
        city: "Lagos",
        venue: "City Hall",
        date: "2026-12-20"
    });

    assert.equal(event.title, "Music Festival");
    assert.equal(event.published, false);
    assert.equal(store.events.has(event.id), true);
});

test("rejects an event without a title", () => {
    const store = createStore();

    expectDomainError(
        () => createEvent(store, {
            title: "",
            city: "Lagos",
            venue: "City Hall",
            date: "2026-12-20"
        }),
        "VALIDATION"
    );

    assert.equal(store.events.size, 0);
});

test("rejects an invalid event date", () => {
    const store = createStore();

    expectDomainError(
        () => createEvent(store, {
            title: "Music Festival",
            city: "Lagos",
            venue: "City Hall",
            date: "2026-02-30"
        }),
        "VALIDATION"
    );

    assert.equal(store.events.size, 0);
});

// S03: TICKET TIERS

test("adds a ticket tier with the correct initial availability", () => {
    const { tier } = setupEvent();

    assert.equal(tier.name, "General");
    assert.equal(tier.priceCents, 500000);
    assert.equal(tier.capacity, 100);
    assert.equal(tier.available, 100);
});

test("rejects a ticket price that is not a whole number", () => {
    const store = createStore();

    const event = createEvent(store, {
        title: "Music Festival",
        city: "Lagos",
        venue: "City Hall",
        date: "2026-12-20"
    });

    expectDomainError(
        () => addTier(store, event.id, {
            name: "General",
            priceCents: 5000.5,
            capacity: 100
        }),
        "VALIDATION"
    );
});

test("rejects a ticket tier with zero capacity", () => {
    const store = createStore();

    const event = createEvent(store, {
        title: "Music Festival",
        city: "Lagos",
        venue: "City Hall",
        date: "2026-12-20"
    });

    expectDomainError(
        () => addTier(store, event.id, {
            name: "General",
            priceCents: 5000,
            capacity: 0
        }),
        "VALIDATION"
    );
});

// S04: PUBLISH AND UNPUBLISH

test("publishes an event with at least one ticket tier", () => {
    const { store, event } = setupEvent();

    publishEvent(store, event.id);

    assert.equal(event.published, true);
});

test("cannot publish an event without ticket tiers", () => {
    const store = createStore();

    const event = createEvent(store, {
        title: "Music Festival",
        city: "Lagos",
        venue: "City Hall",
        date: "2026-12-20"
    });

    expectDomainError(
        () => publishEvent(store, event.id),
        "INVALID_STATE"
    );

    assert.equal(event.published, false);
});

test("unpublishes a published event", () => {
    const { store, event } = setupEvent();

    publishEvent(store, event.id);
    unpublishEvent(store, event.id);

    assert.equal(event.published, false);
});

// S06: BOOKING TICKETS

test("books tickets for a published event", () => {
    const { store, event, tier } = setupEvent();

    publishEvent(store, event.id);

    const booking = bookTickets(store, {
        eventId: event.id,
        tierId: tier.id,
        customerName: "Grace",
        quantity: 2
    });

    assert.equal(booking.quantity, 2);
    assert.equal(booking.totalPriceCents, 1000000);
    assert.equal(booking.status, "PENDING");
    assert.equal(tier.available, 98);
});

test("rejects booking more tickets than available", () => {
    const { store, event, tier } = setupEvent();

    publishEvent(store, event.id);

    tier.available = 1;

    const originalAvailable = tier.available;
    const originalBookingCount = store.bookingsByReference.size;

    expectDomainError(
        () => bookTickets(store, {
            eventId: event.id,
            tierId: tier.id,
            customerName: "Grace",
            quantity: 2
        }),
        "SOLD_OUT"
    );

    assert.equal(tier.available, originalAvailable);
    assert.equal(
        store.bookingsByReference.size,
        originalBookingCount
    );
});

test("rejects a booking quantity of zero", () => {
    const { store, event, tier } = setupEvent();

    publishEvent(store, event.id);

    expectDomainError(
        () => bookTickets(store, {
            eventId: event.id,
            tierId: tier.id,
            customerName: "Grace",
            quantity: 0
        }),
        "VALIDATION"
    );
});

test("rejects a booking quantity greater than ten", () => {
    const { store, event, tier } = setupEvent();

    publishEvent(store, event.id);

    expectDomainError(
        () => bookTickets(store, {
            eventId: event.id,
            tierId: tier.id,
            customerName: "Grace",
            quantity: 11
        }),
        "VALIDATION"
    );
});