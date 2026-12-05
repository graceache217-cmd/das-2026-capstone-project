import test from "node:test";
import assert from "node:assert/strict";
import { now, setClock, resetClock } from "../lib/clock.js";

test("setClock controls the current time", () => {
    setClock("2026-12-04T12:00:00.000Z");

    assert.equal(
        now().toISOString(),
        "2026-12-04T12:00:00.000Z"
    );

    resetClock();
});

test("now returns a separate Date object", () => {
    setClock("2026-12-04T12:00:00.000Z");

    const first = now();
    first.setFullYear(2000);

    assert.equal(
        now().toISOString(),
        "2026-12-04T12:00:00.000Z"
    );

    resetClock();
});

test("setClock rejects an invalid date", () => {
    assert.throws(
        () => setClock("not-a-date"),
        TypeError
    );
});