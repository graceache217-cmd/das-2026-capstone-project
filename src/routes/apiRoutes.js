import { DomainError } from "../errors.js";
import { requireUser, requireRole } from "../http/guards.js";

function httpResult(statusCode, body) {
    return { statusCode, body };
}

function userIdFrom(request) {
    return requireUser(request).id
}

const requireOrganizer = requireRole("organizer");
const requireStaff = requireRole("staff");
function requireCaller(request) {
    if (typeof userIdFrom(request) !== "string" || userIdFrom(request).trim() === "") {
        throw new DomainError("The x-user-id header is required.", "UNAUTHENTICATED");
    }
    return userIdFrom(request).trim();
}

function queryBoolean(value, name) {
    if (value === null) return undefined;
    if (value === "true") return true;
    if (value === "false") return false;
    throw new DomainError(`${name} must be true or false.`, "VALIDATION");
}

export function registerApiRoutes(router, { eventService, bookingService, waitlistService, checkInService, checkInRateLimit }) {
    router.post("/api/checkin", async ({ request }) => {
        checkInRateLimit(request);
        requireStaff(request);

        return httpResult(
            200,
            await checkInService.checkIn(request.body ?? {})
        );
    });
    router.post("/api/events", async ({ request }) => {
     const user = requireOrganizer(request);
     return httpResult(201, await eventService.createEvent(request.body ?? {}, user.id));
    });

    router.post("/api/events/:id/tiers", async ({ request, params }) => {
     const user = requireOrganizer(request);
     return httpResult(201, await eventService.addTier(params.id, request.body ?? {}, user.id));
    });

    router.post("/api/events/:id/publish", async ({ request, params }) => {
     const user = requireOrganizer(request);
     return httpResult(200, await eventService.publishEvent(params.id, user.id));
    });

    // S04 includes unpublishing even though the abbreviated Build 4 route list
    // names only the publish endpoint.
    router.post("/api/events/:id/unpublish", async ({ request, params }) => {
     const user = requireOrganizer(request);
     return httpResult(200, await eventService.unpublishEvent(params.id, user.id));
    });



    router.get("/api/events", async ({ url }) => {
        const params = url.searchParams;
        const rawPrice = params.get("maxPriceCents");
        const maxPriceCents = rawPrice === null ? undefined : (rawPrice.trim() === "" ? Number.NaN : Number(rawPrice));
        const criteria = {
            q: params.has("q") ? params.get("q") : undefined,
            city: params.has("city") ? params.get("city") : undefined,
            from: params.has("from") ? params.get("from") : undefined,
            to: params.has("to") ? params.get("to") : undefined,
            maxPriceCents,
            onlyAvailable: queryBoolean(params.get("onlyAvailable"), "onlyAvailable")
        };        
        return httpResult(200, await eventService.listEvents(criteria, params.get("sortBy") ?? "date"));
     });

     router.get("/api/events/:id", async ({ params }) => {
       return httpResult(200, await eventService.getEvent(params.id));
      });

     router.get("/api/organizer/events", async ({ request }) => {
       const user = requireOrganizer(request);

      return httpResult(
        200,
        await eventService.listOrganizerEvents(user.id)
      );
     });

    router.post("/api/bookings", async ({ request }) =>
        httpResult(201, await bookingService.bookTickets(request.body ?? {}, userIdFrom(request)))
    );

    router.get("/api/bookings", async ({ request }) =>
        httpResult(200, await bookingService.listBookings(userIdFrom(request)))
    );

    router.get("/api/bookings/:reference", async ({ request, params }) =>
        httpResult(200, await bookingService.getBooking(params.reference, userIdFrom(request)))
    );

    router.post("/api/bookings/:reference/pay", async ({ request, params }) => {
        if (request.body?.decline !== undefined && typeof request.body.decline !== "boolean") {
            throw new DomainError("decline must be true or false.", "VALIDATION");
        }
        const shouldDecline = request.body?.decline === true;
        return httpResult(200, await bookingService.pay(
            params.reference,
            userIdFrom(request),
            { shouldDecline }
        ));
    });

    router.get("/api/bookings/:reference/cancellation-preview", async ({ request, params }) =>
    httpResult(
        200,
        await bookingService.getCancellationPreview(
            params.reference,
            userIdFrom(request)
        )
    )
);

    router.post("/api/bookings/:reference/cancel", async ({ request, params }) =>
        httpResult(200, await bookingService.cancel(params.reference, userIdFrom(request)))
    );

     // Get the current attendee's waitlist entries and offers.
     router.get("/api/waitlist", async ({ request }) =>
     httpResult(
        200,
        await waitlistService.listMine(userIdFrom(request))
     )
     );

    // Join the waitlist for a sold-out ticket tier.
    router.post("/api/waitlist", async ({ request }) =>
        httpResult(
            201,
            await waitlistService.join(
                request.body ?? {},
                userIdFrom(request)
            )
        )
    );

    // Accept a waitlist ticket offer.
    router.post("/api/waitlist/offers/:offerId/accept", async ({ request, params }) =>
        httpResult(
            200,
            await waitlistService.accept(
                params.offerId,
                userIdFrom(request)
            )
        )
    );
}
