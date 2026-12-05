import { createHmac, timingSafeEqual } from "node:crypto";
import { DomainError } from "../errors.js";

function getSecret(secret = process.env.TICKET_SECRET) {
    if (typeof secret !== "string" || secret.length < 32) {
        throw new Error(
            "TICKET_SECRET must be set and contain at least 32 characters."
        );
    }

    return secret;
}

function sign(payload, secret) {
    return createHmac("sha256", secret)
        .update(payload)
        .digest("base64url");
}

export function signTicketToken(
    bookingReference,
    { secret, issuedAt = Math.floor(Date.now() / 1000) } = {}
) {
    const signingSecret = getSecret(secret);

    if (
        typeof bookingReference !== "string" ||
        bookingReference.trim() === ""
    ) {
        throw new TypeError("A valid booking reference is required.");
    }

    if (!Number.isSafeInteger(issuedAt) || issuedAt < 0) {
        throw new TypeError("Issued-at time must be a valid timestamp.");
    }

    const payload = Buffer.from(JSON.stringify({
        bookingReference: bookingReference.trim(),
        iat: issuedAt
    })).toString("base64url");

    return `${payload}.${sign(payload, signingSecret)}`;
}

export function verifyTicketToken(token, { secret } = {}) {
    const signingSecret = getSecret(secret);

    try {
        if (typeof token !== "string") {
            throw new Error("Invalid ticket.");
        }

        const parts = token.split(".");

        if (parts.length !== 2 || !parts[0] || !parts[1]) {
            throw new Error("Invalid ticket.");
        }

        const [payload, suppliedSignature] = parts;
        const expectedSignature = sign(payload, signingSecret);

        const expectedBuffer = Buffer.from(expectedSignature);
        const suppliedBuffer = Buffer.from(suppliedSignature);

        if (
            expectedBuffer.length !== suppliedBuffer.length ||
            !timingSafeEqual(expectedBuffer, suppliedBuffer)
        ) {
            throw new Error("Invalid signature.");
        }

        const data = JSON.parse(
            Buffer.from(payload, "base64url").toString("utf8")
        );

        if (
            typeof data.bookingReference !== "string" ||
            data.bookingReference.trim() === "" ||
            !Number.isSafeInteger(data.iat) ||
            data.iat < 0 ||
            Object.keys(data).length !== 2
        ) {
            throw new Error("Invalid ticket payload.");
        }

        return data;
    } catch {
        throw new DomainError("Ticket code is invalid.", "INVALID");
    }
}
