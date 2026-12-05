import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../http/app.js";
import { createMemoryRepository } from "../repositories/memory.js";
import { signToken } from "../lib/token.js";

process.env.JWT_SECRET =
    "build7-test-secret-for-api-123456789";

  const repositoriesByServer = new Map();
async function withServer(run, options = {}) {
    const repository = createMemoryRepository();
    const server = createApp({ ...options, repository });
    
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
repositoriesByServer.set(baseUrl, repository);
    try {
        await run(baseUrl, repository);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
}

const tokensByServer = new Map();

async function request(baseUrl, path, {
    method = "GET",
    body,
    userId,
    repository,
    headers = {}
} = {}) {
    let authorization = {};

    if (userId) {
        if (!tokensByServer.has(baseUrl)) {
            tokensByServer.set(baseUrl, new Map());
        }

        const serverTokens = tokensByServer.get(baseUrl);

        if (!serverTokens.has(userId)) {
            const repository = repositoriesByServer.get(baseUrl);

const signupResponse = await fetch(
    `${baseUrl}/api/auth/signup`,
    {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            email: `${userId}@example.com`,
            password: "securepass123"
        })
    }
);

const signupResult = await signupResponse.json();

assert.equal(signupResponse.status, 201);

if (userId.startsWith("organizer")) {
    const user = await repository.getUser(signupResult.user.id);

    await repository.saveUser({
        ...user,
        role: "organizer"
    });

    const token = signToken({
        sub: user.id,
        role: "organizer"
    });

    serverTokens.set(userId, token);
} else {
    serverTokens.set(userId, signupResult.token);
}
        }

        authorization = {
            Authorization: `Bearer ${serverTokens.get(userId)}`
        };
    }

    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            ...(body === undefined
                ? {}
                : { "Content-Type": "application/json" }),
            ...authorization,
            ...headers
        },
        ...(body === undefined
            ? {}
            : { body: JSON.stringify(body) })
    });

    const data = await response.json();

    return { response, data };
}

async function createPublishedEvent(baseUrl, { title = "Akure Jazz Night", priceCents = 250000, capacity = 5 } = {}) {
    const created = await request(baseUrl, "/api/events", {
        method: "POST", userId: "organizer-1",
        body: { title, city: "Akure", venue: "Civic Centre", date: "2026-12-05" }
    });
    assert.equal(created.response.status, 201);
    const event = created.data;
    const tierResult = await request(baseUrl, `/api/events/${event.id}/tiers`, {
        method: "POST", userId: "organizer-1",
        body: { name: "General", priceCents, capacity }
    });
    assert.equal(tierResult.response.status, 201);
    const published = await request(baseUrl, `/api/events/${event.id}/publish`, { method: "POST", userId: "organizer-1" });
    assert.equal(published.response.status, 200);
    return { event, tier: tierResult.data };
}

test("API creates, publishes, searches, books, declines and successfully pays", async () => {
    let gatewayArguments;
    let chargeCount = 0;
    const paymentGateway = {
        async charge(args) {
            gatewayArguments = args;
            chargeCount++;
            return args.shouldDecline ? { status: "declined" } : { status: "succeeded" };
        }
    };

    await withServer(async (baseUrl) => {
        const created = await request(baseUrl, "/api/events", {
            method: "POST", userId: "organizer-1",
            body: { title: "Akure Jazz Night", city: "Akure", venue: "Civic Centre", date: "2026-12-06" }
        });        
        assert.equal(created.response.status, 201);
        assert.equal(created.data.published, false);

        const hidden = await request(baseUrl, "/api/events");
        assert.deepEqual(hidden.data, []);

        const tier = await request(baseUrl, `/api/events/${created.data.id}/tiers`, {
            method: "POST", userId: "organizer-1",
            body: { name: "General", priceCents: 250000, capacity: 5 }
        });
        assert.equal(tier.response.status, 201);
        assert.equal(tier.data.available, 5);

        const publish = await request(baseUrl, `/api/events/${created.data.id}/publish`, { method: "POST", userId: "organizer-1" });
        assert.equal(publish.response.status, 200);
        assert.equal(publish.data.published, true);

        const searched = await request(baseUrl, "/api/events?q=JAZZ&city=akure&from=2026-12-06&to=2026-12-06&maxPriceCents=250000&sortBy=price&onlyAvailable=true");
        assert.equal(searched.response.status, 200);
        assert.equal(searched.data.length, 1);
        assert.equal(searched.data[0].id, created.data.id);

        const bookingResult = await request(baseUrl, "/api/bookings", {
            method: "POST",
            userId: "attendee-1",
            body: { eventId: created.data.id, tierId: tier.data.id, customerName: "Grace", quantity: 2 }
        });
        assert.equal(bookingResult.response.status, 201);
        const booking = bookingResult.data;
        assert.equal(booking.status, "pending");
        assert.equal(booking.totalPriceCents, 500000);

        const decline = await request(baseUrl, `/api/bookings/${booking.reference}/pay`, {
            method: "POST", userId: "attendee-1", body: { decline: true }
        });
        assert.equal(decline.response.status, 409);
        assert.equal(decline.data.error.code, "PAYMENT_DECLINED");

        const retry = await request(baseUrl, `/api/bookings/${booking.reference}/pay`, {
            method: "POST", userId: "attendee-1", body: { decline: false }
        });
        assert.equal(retry.response.status, 200);
        assert.equal(retry.data.status, "paid");
        assert.equal(retry.data.reference, booking.reference);
        assert.equal(typeof retry.data.ticketToken, "string");
        assert.ok(retry.data.ticketToken.length > 0);

        const paidCancel = await request(baseUrl, `/api/bookings/${booking.reference}/cancel`, {
            method: "POST", userId: "attendee-1"
        });
         assert.equal(paidCancel.response.status, 200);
         assert.equal(paidCancel.data.status, "cancelled");
         assert.equal(paidCancel.data.refundAmountCents, 0);
       

        const repeated = await request(baseUrl, `/api/bookings/${booking.reference}/pay`, {
            method: "POST", userId: "attendee-1", body: { decline: false }
        });
        assert.equal(repeated.response.status, 409);
        assert.equal(repeated.data.error.code, "INVALID_TRANSITION");
        assert.equal(chargeCount, 2, "a paid booking must not be charged again");
        assert.deepEqual(Object.keys(gatewayArguments).sort(), ["amountCents", "shouldDecline"]);
        assert.equal("cardNumber" in gatewayArguments, false);

        const wrongOwner = await request(baseUrl, `/api/bookings/${booking.reference}/pay`, {
            method: "POST", userId: "attendee-2", body: { decline: false }
        });
        assert.equal(wrongOwner.response.status, 403);
        assert.equal(wrongOwner.data.error.code, "FORBIDDEN");
        assert.equal(chargeCount, 2);

        const wrongOwnerRead = await request(
            baseUrl,
            `/api/bookings/${booking.reference}`,
            { userId: "attendee-2" }
        );

        assert.equal(wrongOwnerRead.response.status, 403);
        assert.equal(wrongOwnerRead.data.error.code, "FORBIDDEN");

        const attendeeOneBookings = await request(
            baseUrl,
            "/api/bookings",
            { userId: "attendee-1" }
        );

        assert.equal(attendeeOneBookings.response.status, 200);
        assert.equal(attendeeOneBookings.data.length, 1);
        assert.equal(
            attendeeOneBookings.data[0].reference,
            booking.reference
        );

        const attendeeTwoBookings = await request(
            baseUrl,
            "/api/bookings",
            { userId: "attendee-2" }
        );

        assert.equal(attendeeTwoBookings.response.status, 200);
        assert.equal(attendeeTwoBookings.data.length, 0);
    }, { paymentGateway });
});

test("API cancels an unpaid booking and releases its seats; cancelled bookings cannot be paid", async () => {
    await withServer(async (baseUrl) => {
        const { event, tier } = await createPublishedEvent(baseUrl);
        const booked = await request(baseUrl, "/api/bookings", {
            method: "POST", userId: "attendee-1",
            body: { eventId: event.id, tierId: tier.id, customerName: "Grace", quantity: 2 }
        });
        const reference = booked.data.reference;

        const cancelled = await request(baseUrl, `/api/bookings/${reference}/cancel`, {
            method: "POST", userId: "attendee-1"
        });
        assert.equal(cancelled.response.status, 200);
        assert.equal(cancelled.data.status, "cancelled");

        const afterCancel = await request(baseUrl, "/api/events?onlyAvailable=true");
        assert.equal(afterCancel.data[0].availableTickets, 5);

        const pay = await request(baseUrl, `/api/bookings/${reference}/pay`, {
            method: "POST", userId: "attendee-1", body: { decline: false }
        });
        assert.equal(pay.response.status, 409);
        assert.equal(pay.data.error.code, "INVALID_TRANSITION");
    });
});

test("API requires an x-user-id header for booking and rejects invalid booking quantities", async () => {
    await withServer(async (baseUrl) => {
        const { event, tier } = await createPublishedEvent(baseUrl);
        const noUser = await request(baseUrl, "/api/bookings", {
            method: "POST", body: { eventId: event.id, tierId: tier.id, customerName: "Grace", quantity: 1 }
        });
        assert.equal(noUser.response.status, 401);
        assert.equal(noUser.data.error.code, "UNAUTHENTICATED");

        const invalid = await request(baseUrl, "/api/bookings", {
            method: "POST", userId: "attendee-1",
            body: { eventId: event.id, tierId: tier.id, customerName: "Grace", quantity: 1.5 }
        });
        assert.equal(invalid.response.status, 400);
        assert.equal(invalid.data.error.code, "VALIDATION");
        assert.deepEqual(Object.keys(invalid.data), ["error"]);
    });
});

test("API rejects publishing without tiers and supports unpublishing", async () => {
    await withServer(async (baseUrl) => {
        const created = await request(baseUrl, "/api/events", {
            method: "POST", userId: "organizer-1",
            body: { title: "Draft Event", city: "Akure", venue: "Hall", date: "2026-12-05" }
        });
        const noTierPublish = await request(baseUrl, `/api/events/${created.data.id}/publish`, { method: "POST", userId: "organizer-1" });
        assert.equal(noTierPublish.response.status, 409);
        assert.equal(noTierPublish.data.error.code, "INVALID_STATE");

        await request(baseUrl, `/api/events/${created.data.id}/tiers`, {
            method: "POST", userId: "organizer-1", body: { name: "General", priceCents: 1000, capacity: 3 }
        });
        const publish = await request(baseUrl, `/api/events/${created.data.id}/publish`, { method: "POST", userId: "organizer-1" });
        assert.equal(publish.data.published, true);
        const unpublish = await request(baseUrl, `/api/events/${created.data.id}/unpublish`, { method: "POST", userId: "organizer-1" });
        assert.equal(unpublish.response.status, 200);
        assert.equal(unpublish.data.published, false);
        const publicList = await request(baseUrl, "/api/events");
        assert.deepEqual(publicList.data, []);
    });
});

test("API rejects invalid tier values and overselling without changing availability", async () => {
    await withServer(async (baseUrl) => {
        const created = await request(baseUrl, "/api/events", {
            method: "POST", userId: "organizer-1",
            body: { title: "Capacity Test", city: "Akure", venue: "Hall", date: "2026-12-05" }
        });
        const event = created.data;
        const badTier = await request(baseUrl, `/api/events/${event.id}/tiers`, {
            method: "POST", userId: "organizer-1", body: { name: "Bad Price", priceCents: 12.5, capacity: 2 }
        });
        assert.equal(badTier.response.status, 400);
        assert.equal(badTier.data.error.code, "VALIDATION");

        const tierResult = await request(baseUrl, `/api/events/${event.id}/tiers`, {
            method: "POST", userId: "organizer-1", body: { name: "General", priceCents: 1000, capacity: 1 }
        });
        await request(baseUrl, `/api/events/${event.id}/publish`, { method: "POST", userId: "organizer-1" });
        const tier = tierResult.data;

        const soldOut = await request(baseUrl, "/api/bookings", {
            method: "POST", userId: "attendee-1",
            body: { eventId: event.id, tierId: tier.id, customerName: "Grace", quantity: 2 }
        });
        assert.equal(soldOut.response.status, 409);
        assert.equal(soldOut.data.error.code, "SOLD_OUT");
        const events = await request(baseUrl, "/api/events");
        assert.equal(events.data[0].availableTickets, 1);
    });
});

test("API exposes Build 2 validation and search failures through HTTP", async () => {
    await withServer(async (baseUrl) => {
        const badDate = await request(baseUrl, "/api/events", {
            method: "POST", userId: "organizer-1",
            body: { title: "Bad Date", city: "Akure", venue: "Hall", date: "2026-02-30" }
        });
        assert.equal(badDate.response.status, 400);
        assert.equal(badDate.data.error.code, "VALIDATION");

        const missingCity = await request(baseUrl, "/api/events", {
            method: "POST", userId: "organizer-1",
            body: { title: "No City", city: "", venue: "Hall", date: "2026-12-05" }
        });
        assert.equal(missingCity.data.error.code, "VALIDATION");

        const created = await request(baseUrl, "/api/events", {
            method: "POST", userId: "organizer-1",
            body: { title: "Search Test", city: "Akure", venue: "Hall", date: "2026-12-05" }
        });
        const zeroCapacity = await request(baseUrl, `/api/events/${created.data.id}/tiers`, {
            method: "POST", userId: "organizer-1",
            body: { name: "General", priceCents: 1000, capacity: 0 }
        });
        assert.equal(zeroCapacity.response.status, 400);
        assert.equal(zeroCapacity.data.error.code, "VALIDATION");

        const invalidFrom = await request(baseUrl, "/api/events?from=not-a-date");
        assert.equal(invalidFrom.response.status, 400);
        assert.equal(invalidFrom.data.error.code, "VALIDATION");
        const invalidPrice = await request(baseUrl, "/api/events?maxPriceCents=1.5");
        assert.equal(invalidPrice.response.status, 400);
        assert.equal(invalidPrice.data.error.code, "VALIDATION");
        const invalidSort = await request(baseUrl, "/api/events?sortBy=popularity");
        assert.equal(invalidSort.response.status, 400);
        assert.equal(invalidSort.data.error.code, "VALIDATION");
    });
});

test("API rejects every invalid booking quantity without changing seats", async () => {
    await withServer(async (baseUrl) => {
        const { event, tier } = await createPublishedEvent(baseUrl, { capacity: 10 });
        for (const quantity of [0, -1, 1.5, 11]) {
            const result = await request(baseUrl, "/api/bookings", {
                method: "POST", userId: "attendee-1",
                body: { eventId: event.id, tierId: tier.id, customerName: "Grace", quantity }
            });
            assert.equal(result.response.status, 400, `quantity ${quantity}`);
            assert.equal(result.data.error.code, "VALIDATION");
        }
        const listing = await request(baseUrl, "/api/events");
        assert.equal(listing.data[0].availableTickets, 10);
    });
});

test("API validates event input and returns consistent JSON errors", async () => {
    await withServer(async (baseUrl) => {
        const noIdentity = await request(baseUrl, "/api/events", {
            method: "POST",
            body: { title: "No identity", city: "Akure", venue: "Hall", date: "2026-12-05" }
        });
        assert.equal(noIdentity.response.status, 401);
        assert.equal(noIdentity.data.error.code, "UNAUTHENTICATED");

        const invalid = await request(baseUrl, "/api/events", {
            method: "POST", userId: "organizer-1",
            body: { title: "", city: "Akure", venue: "Hall", date: "2026-02-30" }
        });
        assert.equal(invalid.response.status, 400);
        assert.deepEqual(Object.keys(invalid.data), ["error"]);
        assert.equal(invalid.data.error.code, "VALIDATION");
        assert.equal(typeof invalid.data.error.message, "string");

        const missing = await request(baseUrl, "/api/events/not-real/publish", { method: "POST", userId: "organizer-1" });
        assert.equal(missing.response.status, 404);
        assert.equal(missing.data.error.code, "NOT_FOUND");
    });
});

test("API prevents one organizer from modifying another organizer's event", async () => {
    await withServer(async (baseUrl) => {
        const created = await request(baseUrl, "/api/events", {
            method: "POST",
            userId: "organizer-1",
            body: {
                title: "Ownership Test",
                city: "Akure",
                venue: "Civic Centre",
                date: "2026-12-05"
            }
        });

        assert.equal(created.response.status, 201);

        const eventId = created.data.id;

        const wrongTier = await request(
            baseUrl,
            `/api/events/${eventId}/tiers`,
            {
                method: "POST",
                userId: "organizer-2",
                body: {
                    name: "General",
                    priceCents: 1000,
                    capacity: 5
                }
            }
        );

        assert.equal(wrongTier.response.status, 403);
        assert.equal(wrongTier.data.error.code, "FORBIDDEN");

        const wrongPublish = await request(
            baseUrl,
            `/api/events/${eventId}/publish`,
            {
                method: "POST",
                userId: "organizer-2"
            }
        );

        assert.equal(wrongPublish.response.status, 403);
        assert.equal(wrongPublish.data.error.code, "FORBIDDEN");
    });
});

test("API allows an attendee to join a sold-out tier waitlist", async () => {
    await withServer(async (baseUrl) => {
        const { event, tier } = await createPublishedEvent(
            baseUrl,
            { capacity: 1 }
        );

        const booking = await request(baseUrl, "/api/bookings", {
            method: "POST",
            userId: "attendee-1",
            body: {
                eventId: event.id,
                tierId: tier.id,
                customerName: "Grace",
                quantity: 1
            }
        });

        assert.equal(booking.response.status, 201);

        const joined = await request(baseUrl, "/api/waitlist", {
            method: "POST",
            userId: "attendee-2",
            body: {
                eventId: event.id,
                tierId: tier.id,
                quantity: 1
            }
        });

        assert.equal(joined.response.status, 201);
        assert.equal(joined.data.status, "waiting");
        assert.equal(typeof joined.data.userId, "string");
        assert.ok(joined.data.userId.length > 0);
    });
});

test("API prevents an attendee from joining the same waitlist twice", async () => {
    await withServer(async (baseUrl) => {
        const { event, tier } = await createPublishedEvent(
            baseUrl,
            { capacity: 1 }
        );

        await request(baseUrl, "/api/bookings", {
            method: "POST",
            userId: "attendee-1",
            body: {
                eventId: event.id,
                tierId: tier.id,
                customerName: "Grace",
                quantity: 1
            }
        });

        const body = {
            eventId: event.id,
            tierId: tier.id,
            quantity: 1
        };

        const first = await request(baseUrl, "/api/waitlist", {
            method: "POST",
            userId: "attendee-2",
            body
        });

        assert.equal(first.response.status, 201);

        const second = await request(baseUrl, "/api/waitlist", {
            method: "POST",
            userId: "attendee-2",
            body
        });

        assert.equal(second.data.error.code, "ALREADY_ON_WAITLIST");
    });
});
