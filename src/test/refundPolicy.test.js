import test from "node:test";
import assert from "node:assert/strict";
import { calculateRefund } from "../domain/refundPolicy.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-04T12:00:00.000Z");

function eventDate(daysFromNow) {
    return new Date(now.getTime() + daysFromNow * DAY_MS).toISOString();
}

test("refund is 100% when event is exactly 7 days away", () => {
    assert.equal(
        calculateRefund({
            amountCents: 10001,
            startsAt: eventDate(7),
            now
        }),
        10001
    );
});

test("refund is 50% when event is 6 days and 23 hours away", () => {
    assert.equal(
        calculateRefund({
            amountCents: 10001,
            startsAt: new Date(now.getTime() + 7 * DAY_MS - 60 * 60 * 1000),
            now
        }),
        5000
    );
});

test("refund is 50% when event is exactly 2 days away", () => {
    assert.equal(
        calculateRefund({
            amountCents: 10000,
            startsAt: eventDate(2),
            now
        }),
        5000
    );
});

test("refund is 0% when event is 1 day and 23 hours away", () => {
    assert.equal(
        calculateRefund({
            amountCents: 10000,
            startsAt: new Date(now.getTime() + 2 * DAY_MS - 60 * 60 * 1000),
            now
        }),
        0
    );
});

test("refund is rejected when event has already started", () => {
    assert.throws(
        () => calculateRefund({
            amountCents: 10000,
            startsAt: eventDate(-1),
            now
        }),
        { code: "EVENT_STARTED" }
    );
});