import test from "node:test";
import assert from "node:assert/strict";
import {
    charge,
    refund,
    createMockPaymentGateway
} from "../lib/mockPaymentGateway.js";

test("refund succeeds with the requested amount", async () => {
    const result = await refund({ amountCents: 5000 });

    assert.deepEqual(result, {
        status: "succeeded",
        amountCents: 5000
    });
});

test("refund can simulate failure", async () => {
    const result = await refund({
        amountCents: 5000,
        shouldFail: true
    });

    assert.deepEqual(result, { status: "failed" });
});

test("refund rejects invalid amounts", async () => {
    await assert.rejects(
        refund({ amountCents: -100 }),
        TypeError
    );
});

test("payment gateway exposes charge and refund", () => {
    const gateway = createMockPaymentGateway();

    assert.equal(typeof gateway.charge, "function");
    assert.equal(typeof gateway.refund, "function");
});

test("existing charge function still works", async () => {
    const result = await charge({ amountCents: 3000 });

    assert.deepEqual(result, {
        status: "succeeded",
        amountCents: 3000
    });
});