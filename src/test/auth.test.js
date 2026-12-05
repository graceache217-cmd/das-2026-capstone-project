import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../http/app.js";
import { createMemoryRepository } from "../repositories/memory.js";
import { signToken } from "../lib/token.js";
import { requireRole } from "../http/guards.js";

process.env.JWT_SECRET =
    "build7-test-secret-for-authentication-123456789";

test("signup creates an account and returns a signed token", async (t) => {
    const repository = createMemoryRepository();
    const server = createApp({ repository });

    await new Promise((resolve) => {
        server.listen(0, resolve);
    });

    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    }));

    const address = server.address();
    const response = await fetch(
        `http://127.0.0.1:${address.port}/api/auth/signup`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: "attendee@example.com",
                password: "securepass123",
                role: "attendee"
            })
        }
    );

    const result = await response.json();

    assert.equal(response.status, 201);
    assert.ok(result.token);
    assert.equal(result.user.email, "attendee@example.com");
    assert.equal(result.user.role, "attendee");
    assert.equal("password" in result.user, false);
    assert.equal("passwordHash" in result.user, false);
});

test("public signup rejects organizer and staff roles", async (t) => {
    const repository = createMemoryRepository();
    const server = createApp({ repository });

    await new Promise((resolve) => {
        server.listen(0, resolve);
    });

    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    }));

    const address = server.address();

    for (const role of ["organizer", "staff"]) {
        const response = await fetch(
            `http://127.0.0.1:${address.port}/api/auth/signup`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email: `${role}@example.com`,
                    password: "securepass123",
                    role
                })
            }
        );

        const result = await response.json();

        assert.equal(response.status, 403);
        assert.equal(result.error.code, "FORBIDDEN");
    }
});

test("login accepts correct credentials and rejects a wrong password", async (t) => {
    const repository = createMemoryRepository();
    const server = createApp({ repository });

    await new Promise((resolve) => {
        server.listen(0, resolve);
    });

    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    }));

    const url = `http://127.0.0.1:${server.address().port}`;

    await fetch(`${url}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "login@example.com",
            password: "securepass123",
            role: "attendee"
        })
    });

    const loginResponse = await fetch(`${url}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "login@example.com",
            password: "securepass123"
        })
    });

    const loginResult = await loginResponse.json();

    assert.equal(loginResponse.status, 200);
    assert.ok(loginResult.token);

    const wrongResponse = await fetch(`${url}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "login@example.com",
            password: "wrongpass123"
        })
    });

    const wrongResult = await wrongResponse.json();

    assert.equal(wrongResponse.status, 401);
    assert.equal(wrongResult.error.code, "INVALID_CREDENTIALS");
});

test("signup rejects an email that is already registered", async (t) => {
    const repository = createMemoryRepository();
    const server = createApp({ repository });

    await new Promise((resolve) => {
        server.listen(0, resolve);
    });

    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    }));

    const url = `http://127.0.0.1:${server.address().port}`;

    const signup = () => fetch(`${url}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "duplicate@example.com",
            password: "securepass123",
            role: "attendee"
        })
    });

    await signup();

    const response = await signup();
    const result = await response.json();

    assert.equal(response.status, 409);
    assert.equal(result.error.code, "EMAIL_TAKEN");
});

test("auth/me rejects missing tokens and accepts valid tokens", async (t) => {
    const repository = createMemoryRepository();
    const server = createApp({ repository });

    await new Promise((resolve) => {
        server.listen(0, resolve);
    });

    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    }));

    const url = `http://127.0.0.1:${server.address().port}`;

    const signupResponse = await fetch(`${url}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            email: "me@example.com",
            password: "securepass123",
            role: "attendee"
        })
    });

    const signupResult = await signupResponse.json();

    const missingTokenResponse = await fetch(`${url}/api/auth/me`);

    assert.equal(missingTokenResponse.status, 401);

    const meResponse = await fetch(`${url}/api/auth/me`, {
        headers: {
            Authorization: `Bearer ${signupResult.token}`
        }
    });

    const meResult = await meResponse.json();

    assert.equal(meResponse.status, 200);
    assert.equal(meResult.user.email, "me@example.com");
});

test("auth/me rejects an invalid token", async (t) => {
    const repository = createMemoryRepository();
    const server = createApp({ repository });

    await new Promise((resolve) => {
        server.listen(0, resolve);
    });

    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    }));

    const response = await fetch(
        `http://127.0.0.1:${server.address().port}/api/auth/me`,
        {
            headers: {
                Authorization: "Bearer invalid.token.value"
            }
        }
    );

    const result = await response.json();

    assert.equal(response.status, 401);
    assert.equal(result.error.code, "UNAUTHENTICATED");
});

test("auth/me rejects an expired token", async (t) => {
    const repository = createMemoryRepository();
    const server = createApp({ repository });

    await new Promise((resolve) => {
        server.listen(0, resolve);
    });

    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    }));

    const expiredToken = signToken(
        { sub: "user-123", role: "attendee" },
        { expiresInSeconds: 1 }
    );

    await new Promise((resolve) => setTimeout(resolve, 1100));

    const response = await fetch(
        `http://127.0.0.1:${server.address().port}/api/auth/me`,
        {
            headers: {
                Authorization: `Bearer ${expiredToken}`
            }
        }
    );

    const result = await response.json();

    assert.equal(response.status, 401);
    assert.equal(result.error.code, "UNAUTHENTICATED");
});

test("attendee is rejected by an organizer-only guard", () => {
    const token = signToken({
        sub: "attendee-123",
        role: "attendee"
    });

    const request = {
        headers: {
            authorization: `Bearer ${token}`
        }
    };

    const organizerOnly = requireRole("organizer");

    assert.throws(
        () => organizerOnly(request),
        (error) => {
            assert.equal(error.code, "FORBIDDEN");
            return true;
        }
    );
});