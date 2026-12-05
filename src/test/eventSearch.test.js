import test from "node:test";
import assert from "node:assert/strict";

import { DomainError } from "../errors.js";

import {
    filterEvents,
    sortEvents,
    searchEvents
} from "../eventSearch.js";

// Sample events for testing.
const events = [
    {
        id: "event-1",
        title: "Music Festival",
        city: "Akure",
        venue: "City Hall",
        date: "2026-12-10",
        cheapestTierPriceCents: 500000,
        availableTickets: 50
    },
    {
        id: "event-2",
        title: "Tech Conference",
        city: "Lagos",
        venue: "Innovation Centre",
        date: "2026-11-20",
        cheapestTierPriceCents: 300000,
        availableTickets: 0
    },
    {
        id: "event-3",
        title: "Food Exhibition",
        city: "Akure",
        venue: "Cultural Centre",
        date: "2026-11-25",
        cheapestTierPriceCents: 200000,
        availableTickets: 100
    },
    {
        id: "event-4",
        title: "Art Exhibition",
        city: "Abuja",
        venue: "National Gallery",
        date: "2026-12-10",
        cheapestTierPriceCents: null,
        availableTickets: 0
    }
];

// Helper to check DomainError codes.
function expectDomainError(action, expectedCode) {
    assert.throws(action, (error) => {
        assert.ok(error instanceof DomainError);
        assert.equal(error.code, expectedCode);
        return true;
    });
}

// FILTER TESTS

test("searches event titles without case sensitivity", () => {
    const result = filterEvents(events, {
        q: "MUSIC"
    });

    assert.equal(result.length, 1);
    assert.equal(result[0].id, "event-1");
});

test("searches event venues", () => {
    const result = filterEvents(events, {
        q: "innovation"
    });

    assert.equal(result.length, 1);
    assert.equal(result[0].id, "event-2");
});

test("filters events by city ignoring case", () => {
    const result = filterEvents(events, {
        city: "akure"
    });

    assert.equal(result.length, 2);
});

test("filters events by inclusive date range", () => {
    const result = filterEvents(events, {
        from: "2026-11-20",
        to: "2026-11-25"
    });

    assert.equal(result.length, 2);
});

test("filters events by maximum ticket price", () => {
    const result = filterEvents(events, {
        maxPriceCents: 300000
    });

    assert.equal(result.length, 2);
});

test("excludes events without ticket prices when filtering by price", () => {
    const result = filterEvents(events, {
        maxPriceCents: 500000
    });

    assert.equal(
        result.some((event) => event.id === "event-4"),
        false
    );
});

test("filters out events without available tickets", () => {
    const result = filterEvents(events, {
        onlyAvailable: true
    });

    assert.equal(result.length, 2);
});

test("combines multiple search filters", () => {
    const result = filterEvents(events, {
        city: "Akure",
        maxPriceCents: 300000,
        onlyAvailable: true
    });

    assert.equal(result.length, 1);
    assert.equal(result[0].id, "event-3");
});

test("rejects invalid date filters", () => {
    expectDomainError(
        () => filterEvents(events, { from: "invalid-date" }),
        "VALIDATION"
    );
});

test("rejects invalid maximum prices", () => {
    expectDomainError(
        () => filterEvents(events, { maxPriceCents: 300000.5 }),
        "VALIDATION"
    );
});

test("does not modify the original event array when filtering", () => {
    const original = [...events];

    filterEvents(events, { city: "Akure" });

    assert.deepEqual(events, original);
});

// SORTING TESTS

test("sorts events by earliest date", () => {
    const result = sortEvents(events, "date");

    assert.deepEqual(
        result.map((event) => event.id),
        ["event-2", "event-3", "event-4", "event-1"]
    );
});

test("sorts events by cheapest ticket price", () => {
    const result = sortEvents(events, "price");

    assert.deepEqual(
        result.map((event) => event.id),
        ["event-3", "event-2", "event-1", "event-4"]
    );
});

test("sorts events by available tickets, highest first", () => {
    const result = sortEvents(events, "availability");

    assert.deepEqual(
        result.map((event) => event.id),
        ["event-3", "event-1", "event-4", "event-2"]
    );
});

test("rejects unknown sorting options", () => {
    expectDomainError(
        () => sortEvents(events, "popularity"),
        "VALIDATION"
    );
});

test("does not modify the original event array when sorting", () => {
    const original = [...events];

    sortEvents(events, "price");

    assert.deepEqual(events, original);
});

test("sorts an empty event array", () => {
    assert.deepEqual(sortEvents([], "date"), []);
});

// COMBINED SEARCH TESTS

test("searchEvents filters and sorts events", () => {
    const result = searchEvents(
        events,
        { city: "Akure" },
        "date"
    );

    assert.deepEqual(
        result.map((event) => event.id),
        ["event-3", "event-1"]
    );
});