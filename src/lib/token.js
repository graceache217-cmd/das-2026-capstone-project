import { createHmac, timingSafeEqual } from "node:crypto";
import { DomainError } from "../errors.js";

const DEFAULT_EXPIRY_SECONDS = 60 * 60;

function getSecret(secret = process.env.JWT_SECRET) {
    if (typeof secret !== "string" || secret.length < 32) {
        throw new Error(
            "JWT_SECRET must be set and contain at least 32 characters."
        );
    }

    return secret;
}

function encode(value) {
    return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function createSignature(input, secret) {
    return createHmac("sha256", secret)
        .update(input)
        .digest("base64url");
}

export function signToken(
    payload,
    { secret, expiresInSeconds = DEFAULT_EXPIRY_SECONDS } = {}
) {
    const signingSecret = getSecret(secret);

    if (
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload)
    ) {
        throw new TypeError("Token payload must be an object.");
    }

    if (
        !Number.isSafeInteger(expiresInSeconds) ||
        expiresInSeconds < 1
    ) {
        throw new TypeError("Token expiry must be a positive whole number.");
    }

    const now = Math.floor(Date.now() / 1000);

    const header = encode({
        alg: "HS256",
        typ: "JWT"
    });

    const body = encode({
        ...payload,
        iat: now,
        exp: now + expiresInSeconds
    });

    const unsignedToken = `${header}.${body}`;
    const signature = createSignature(unsignedToken, signingSecret);

    return `${unsignedToken}.${signature}`;
}

export function verifyToken(token, { secret } = {}) {
    try {
        const signingSecret = getSecret(secret);

        if (typeof token !== "string") {
            throw new Error("Invalid token.");
        }

        const parts = token.split(".");

        if (parts.length !== 3) {
            throw new Error("Invalid token.");
        }

        const [encodedHeader, encodedPayload, suppliedSignature] = parts;

        const header = JSON.parse(
            Buffer.from(encodedHeader, "base64url").toString("utf8")
        );

        if (header.alg !== "HS256") {
            throw new Error("Unsupported token algorithm.");
        }

        const expectedSignature = createSignature(
            `${encodedHeader}.${encodedPayload}`,
            signingSecret
        );

        const expectedBuffer = Buffer.from(expectedSignature);
        const suppliedBuffer = Buffer.from(suppliedSignature);

        if (
            expectedBuffer.length !== suppliedBuffer.length ||
            !timingSafeEqual(expectedBuffer, suppliedBuffer)
        ) {
            throw new Error("Invalid signature.");
        }

        const payload = JSON.parse(
            Buffer.from(encodedPayload, "base64url").toString("utf8")
        );

        const now = Math.floor(Date.now() / 1000);

        if (
            !Number.isSafeInteger(payload.exp) ||
            payload.exp <= now
        ) {
            throw new Error("Token has expired or has no valid expiry.");
        }

        return payload;
    } catch {
        throw new DomainError(
            "A valid authentication token is required.",
            "UNAUTHENTICATED"
        );
    }
}