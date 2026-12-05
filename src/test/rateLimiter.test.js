import test from "node:test";
import assert from "node:assert/strict";
import { createIpRateLimiter } from "../lib/rateLimiter.js";

test("allows requests within the configured limit", () => {
    const checkLimit = createIpRateLimiter({
        limit: 2,
        windowMs: 60_000
    });

    const request = {
        socket: { remoteAddress: "127.0.0.1" }
    };

    assert.doesNotThrow(() => checkLimit(request));
    assert.doesNotThrow(() => checkLimit(request));
});

test("blocks requests above the configured limit", () => {
    const checkLimit = createIpRateLimiter({
        limit: 2,
        windowMs: 60_000
    });

    const request = {
        socket: { remoteAddress: "127.0.0.1" }
    };

    checkLimit(request);
    checkLimit(request);

    assert.throws(
        () => checkLimit(request),
        error => error.code === "RATE_LIMITED"
    );
});

test("tracks different IP addresses separately", () => {
    const checkLimit = createIpRateLimiter({
        limit: 1,
        windowMs: 60_000
    });

    const firstIp = {
        socket: { remoteAddress: "127.0.0.1" }
    };

    const secondIp = {
        socket: { remoteAddress: "192.168.1.10" }
    };

    assert.doesNotThrow(() => checkLimit(firstIp));
    assert.doesNotThrow(() => checkLimit(secondIp));

    assert.throws(
        () => checkLimit(firstIp),
        error => error.code === "RATE_LIMITED"
    );
});