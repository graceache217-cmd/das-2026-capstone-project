// The gateway receives only an amount and a test outcome, never card details.
export async function charge({ amountCents, shouldDecline = false }) {
    if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
        throw new TypeError("amountCents must be a non-negative whole number.");
    }

    await Promise.resolve();

    return shouldDecline
        ? { status: "declined" }
        : { status: "succeeded", amountCents };
}

export async function refund({ amountCents, shouldFail = false }) {
    if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
        throw new TypeError("amountCents must be a non-negative whole number.");
    }

    await Promise.resolve();

    return shouldFail
        ? { status: "failed" }
        : { status: "succeeded", amountCents };
}

export function createMockPaymentGateway() {
    return Object.freeze({ charge, refund });
}