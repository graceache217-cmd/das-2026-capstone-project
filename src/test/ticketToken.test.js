import test from "node:test";
import assert from "node:assert/strict";
import {
    signTicketToken,
    verifyTicketToken
} from "../lib/ticketToken.js";

const secret = "test-ticket-secret-with-at-least-32-characters";

test("signs and verifies a ticket token", () => {
    const token = signTicketToken("BOOK-123", {
        secret,
        issuedAt: 1765000000
    });

    const result = verifyTicketToken(token, { secret });

    assert.deepEqual(result, {
        bookingReference: "BOOK-123",
        iat: 1765000000
    });
});

test("rejects an edited ticket token", () => {
    const token = signTicketToken("BOOK-123", { secret });
    const [payload, signature] = token.split(".");
    const forgedSignature = `${signature.slice(0, -1)}${signature.endsWith("A") ? "B" : "A"}`;
    const forged = `${payload}.${forgedSignature}`;

    assert.throws(
        () => verifyTicketToken(forged, { secret }),
        { code: "INVALID" }
    );
});

test("rejects a token signed with a different secret", () => {
    const token = signTicketToken("BOOK-123", { secret });

    assert.throws(
        () => verifyTicketToken(token, {
            secret: "another-secret-with-at-least-32-characters"
        }),
        { code: "INVALID" }
    );
});

test("ticket payload contains no personal information", () => {
    const token = signTicketToken("BOOK-123", { secret });
    const result = verifyTicketToken(token, { secret });

    assert.equal(Object.hasOwn(result, "name"), false);
    assert.equal(Object.hasOwn(result, "email"), false);
});

