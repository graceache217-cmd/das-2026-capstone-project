import test from "node:test";
import assert from "node:assert/strict";
import { Router } from "../http/router.js";

test("matches a route by HTTP method and exact path", () => {
    const router = new Router();
    const handler = () => "matched";
    router.get("/events", handler);

    assert.equal(router.match("GET", "/events").handler, handler);
    assert.equal(router.match("POST", "/events"), null);
    assert.equal(router.match("GET", "/events/1"), null);
});

test("matches named path parameters", () => {
    const router = new Router();
    const handler = () => "matched";
    router.get("/events/:eventId/bookings/:bookingId", handler);

    const match = router.match("GET", "/events/event-7/bookings/booking-3");
    assert.equal(match.handler, handler);
    assert.deepEqual(match.params, {
        eventId: "event-7",
        bookingId: "booking-3"
    });
});

test("decodes route parameters", () => {
    const router = new Router();
    router.get("/users/:name", () => {});

    assert.equal(router.match("GET", "/users/Grace%20Ache").params.name, "Grace Ache");
});
