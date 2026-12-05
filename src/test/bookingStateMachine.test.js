import test from "node:test";
import assert from "node:assert/strict";
import { DomainError } from "../errors.js";
import {
    BOOKING_STATES,
    canTransition,
    assertTransition
} from "../domain/bookingStateMachine.js";

const allowed = [
    ["pending", "paid"],
    ["pending", "cancelled"],
    ["paid", "checked_in"],
    ["paid", "refunded"],
    ["paid", "cancelled"]
];

const illegal = [
    ["pending", "checked_in"],
    ["pending", "refunded"],
    ["paid", "pending"],
    ["cancelled", "pending"],
    ["cancelled", "paid"],
    ["cancelled", "refunded"],
    ["cancelled", "checked_in"],
    ["refunded", "pending"],
    ["refunded", "paid"],
    ["refunded", "cancelled"],
    ["refunded", "checked_in"],
    ["checked_in", "pending"],
    ["checked_in", "paid"],
    ["checked_in", "cancelled"],
    ["checked_in", "refunded"]
];

for (const [from, to] of allowed) {
    test(`allows booking transition ${from} -> ${to}`, () => {
        assert.equal(canTransition(from, to), true);
        assert.equal(assertTransition(from, to), true);
    });
}

for (const [from, to] of illegal) {
    test(`rejects booking transition ${from} -> ${to}`, () => {
        assert.equal(canTransition(from, to), false);
        assert.throws(
            () => assertTransition(from, to),
            (error) => error instanceof DomainError &&
                error.code === "INVALID_TRANSITION"
        );
    });
}

test("exposes the five required booking states", () => {
    assert.deepEqual(Object.values(BOOKING_STATES), [
        "pending", "paid", "cancelled", "refunded", "checked_in"
    ]);
});

test("rejects unknown state names", () => {
    assert.equal(canTransition("unknown", "paid"), false);
    assert.throws(
        () => assertTransition("unknown", "paid"),
        { code: "INVALID_TRANSITION" }
    );
});
