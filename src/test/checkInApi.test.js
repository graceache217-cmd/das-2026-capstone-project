import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../http/app.js";
import { randomUUID } from "node:crypto";
import { createMemoryRepository } from "../repositories/memory.js";
import { signToken } from "../lib/token.js";

const SECRET = "test-ticket-secret-at-least-32-characters";

process.env.JWT_SECRET = "build7-test-secret-for-api-123456789";
process.env.TICKET_SECRET = SECRET;

const repositoriesByServer = new Map();

async function withServer(run) {
    const repository = createMemoryRepository();
    const server = createApp({ repository });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));

    const baseUrl = `http://127.0.0.1:${server.address().port}`;
repositoriesByServer.set(baseUrl, repository);

    try {
        await run(baseUrl);
    } finally {
        await new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        });
    }
}

const RUN_ID = randomUUID();
const tokensByUser = new Map();
async function request(baseUrl, path, {
    method = "GET",
    body,
    userId,
    role = "attendee"
} = {}) {
    const headers = {};

    if (userId) {
        if (!tokensByUser.has(userId)) {
            const signup = await fetch(`${baseUrl}/api/auth/signup`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: `${userId}-${RUN_ID}@example.com`,
                    password: "securepass123"
                })
            });

            const account = await signup.json();

            if (signup.status !== 201) {
                throw new Error(`Signup failed: ${JSON.stringify(account)}`);
            }

            if (role !== "attendee") {
                const repository = repositoriesByServer.get(baseUrl);
                const user = await repository.getUser(account.user.id);

                await repository.saveUser({
                    ...user,
                    role
                });

                tokensByUser.set(
                    userId,
                    signToken({ sub: user.id, role })
                );
            } else {
                tokensByUser.set(userId, account.token);
            }
        }

        headers.Authorization = `Bearer ${tokensByUser.get(userId)}`;
    }

    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            ...headers,
            ...(body === undefined ? {} : {
                "Content-Type": "application/json"
            })
        },
        ...(body === undefined ? {} : {
            body: JSON.stringify(body)
        })
    });

    return {
        response,
        data: await response.json()
    };
}

async function createPaidBooking(baseUrl, suffix = "one") {
    const eventResult = await request(baseUrl, "/api/events", {
        method: "POST",
        userId: `organizer-${suffix}`,
        role: "organizer",
        body: {
            title: "Check-in Test Event",
            city: "Akure",
            venue: "FUTA Hall",
            date: "2026-12-20"
        }
    });

    assert.equal(eventResult.response.status, 201);

    const event = eventResult.data;

    const tierResult = await request(
        baseUrl,
        `/api/events/${event.id}/tiers`,
        {
            method: "POST",
            userId: `organizer-${suffix}`,
            role: "organizer",
            body: {
                name: "General",
                priceCents: 500000,
                capacity: 5
            }
        }
    );

    assert.equal(tierResult.response.status, 201);

    const publish = await request(
        baseUrl,
        `/api/events/${event.id}/publish`,
        {
            method: "POST",
            userId: `organizer-${suffix}`,
            role: "organizer"
        }
    );

    assert.equal(publish.response.status, 200);

    const bookingResult = await request(baseUrl, "/api/bookings", {
        method: "POST",
        userId: `attendee-${suffix}`,
        body: {
            eventId: event.id,
            tierId: tierResult.data.id,
            customerName: "Test Attendee",
            quantity: 1
        }
    });

    assert.equal(bookingResult.response.status, 201);

    const booking = bookingResult.data;

    const payment = await request(
        baseUrl,
        `/api/bookings/${booking.reference}/pay`,
        {
            method: "POST",
            userId: `attendee-${suffix}`,
            body: { decline: false }
        }
    );

    assert.equal(payment.response.status, 200);
    assert.equal(typeof payment.data.ticketToken, "string");

    return { event, booking, token: payment.data.ticketToken };
}

test("staff can check in a valid paid ticket", async () => {
    await withServer(async baseUrl => {
        const { event, token } = await createPaidBooking(baseUrl);

        const result = await request(baseUrl, "/api/checkin", {
            method: "POST",
            userId: "staff-one",
            role: "staff",
            body: { token, eventId: event.id }
        });

        assert.equal(result.response.status, 200);
        assert.equal(result.data.status, "checked_in");
    });
});

test("an attendee cannot check in a ticket", async () => {
    await withServer(async baseUrl => {
        const { event, token } = await createPaidBooking(baseUrl);

        const result = await request(baseUrl, "/api/checkin", {
            method: "POST",
            userId: "attendee-scanner",
            body: { token, eventId: event.id }
        });

        assert.equal(result.response.status, 403);
        assert.equal(result.data.error.code, "FORBIDDEN");
    });
});

test("a forged ticket is rejected by the API", async () => {
    await withServer(async baseUrl => {
        const { event, token } = await createPaidBooking(baseUrl);
        const forgedToken = `${token}x`;

        const result = await request(baseUrl, "/api/checkin", {
            method: "POST",
            userId: "staff-forged",
            role: "staff",
            body: { token: forgedToken, eventId: event.id }
        });

        assert.equal(result.response.status, 400);
        assert.equal(result.data.error.code, "INVALID");
    });
});

test("a second scan of the same ticket is rejected", async () => {
    await withServer(async baseUrl => {
        const { event, token } = await createPaidBooking(baseUrl);

        const first = await request(baseUrl, "/api/checkin", {
            method: "POST",
            userId: "staff-repeat",
            role: "staff",
            body: { token, eventId: event.id }
        });

        assert.equal(first.response.status, 200);

        const second = await request(baseUrl, "/api/checkin", {
            method: "POST",
            userId: "staff-repeat",
            role: "staff",
            body: { token, eventId: event.id }
        });

        assert.equal(second.response.status, 409);
        assert.equal(second.data.error.code, "ALREADY_CHECKED_IN");
    });
});

test("a ticket cannot be used at another event", async () => {
    await withServer(async baseUrl => {
        const { token } = await createPaidBooking(baseUrl, "wrong-event");
        const otherEvent = await createPaidBooking(baseUrl, "other-event");

        const result = await request(baseUrl, "/api/checkin", {
            method: "POST",
            userId: "staff-wrong-event",
            role: "staff",
            body: { token, eventId: otherEvent.event.id }
        });

        assert.equal(result.response.status, 403);
        assert.equal(result.data.error.code, "FORBIDDEN");
    });
});

test("simultaneous scans allow exactly one check-in", async () => {
    await withServer(async baseUrl => {
        const { event, token } = await createPaidBooking(
            baseUrl,
            "simultaneous"
        );

        const [first, second] = await Promise.all([
            request(baseUrl, "/api/checkin", {
                method: "POST",
                userId: "staff-simultaneous-one",
                role: "staff",
                body: { token, eventId: event.id }
            }),
            request(baseUrl, "/api/checkin", {
                method: "POST",
                userId: "staff-simultaneous-two",
                role: "staff",
                body: { token, eventId: event.id }
            })
        ]);

        const statuses = [
            first.response.status,
            second.response.status
        ].sort();

        assert.deepEqual(statuses, [200, 409]);
    });
});