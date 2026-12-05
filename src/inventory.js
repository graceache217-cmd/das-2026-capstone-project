import { DomainError } from "./errors.js";
import { newId, newReference } from "./ids.js";
import { Queue } from "./waitlistQueue.js";

// Create the application's in-memory storage.
export function createStore() {
    return {
        events: new Map(),
        tiers: new Map(),
        bookingsByReference: new Map(),
        waitlists: new Map()
    };
}

// Validate required text.
function requireText(value, fieldName) {
    if (typeof value !== "string" || value.trim() === "") {
        throw new DomainError(
            `${fieldName} is required.`,
            "VALIDATION"
        );
    }

    return value.trim();
}

// Validate positive integers.
function requirePositiveInteger(value, fieldName) {
    if (!Number.isSafeInteger(value) || value <= 0) {
        throw new DomainError(
            `${fieldName} must be a positive integer.`,
            "VALIDATION"
        );
    }

    return value;
}

// Find an event or throw an error.
function getEvent(store, eventId) {
    const event = store.events.get(eventId);

    if (!event) {
        throw new DomainError(
            `Event "${eventId}" was not found.`,
            "NOT_FOUND"
        );
    }

    return event;
}

// Find a ticket tier or throw an error.
function getTier(store, tierId) {
    const tier = store.tiers.get(tierId);

    if (!tier) {
        throw new DomainError(
            `Ticket tier "${tierId}" was not found.`,
            "NOT_FOUND"
        );
    }

    return tier;
}

// Create an event.
export function createEvent(
    store,
    { title, city, venue, date }
) {
    if (!store || !(store.events instanceof Map)) {
        throw new DomainError(
            "A valid store is required.",
            "VALIDATION"
        );
    }

    title = requireText(title, "Event title");
    city = requireText(city, "City");
    venue = requireText(venue, "Venue");
    date = requireText(date, "Event date");

    // Validate YYYY-MM-DD and reject impossible dates.
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);

    if (!dateMatch) {
        throw new DomainError(
            "Date must use YYYY-MM-DD format.",
            "VALIDATION"
        );
    }

    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const day = Number(dateMatch[3]);

    const parsedDate = new Date(Date.UTC(year, month - 1, day));

    if (
        parsedDate.getUTCFullYear() !== year ||
        parsedDate.getUTCMonth() !== month - 1 ||
        parsedDate.getUTCDate() !== day
    ) {
        throw new DomainError(
            "The event date is not a valid calendar date.",
            "VALIDATION"
        );
    }

    const event = {
        id: newId(),
        title,
        city,
        venue,
        date,
        published: false,
        tierIds: []
    };

    store.events.set(event.id, event);

    return event;
}

// Add a ticket tier to an event.
export function addTier(
    store,
    eventId,
    { name, priceCents, capacity }
) {
    const event = getEvent(store, eventId);

    if (event.published) {
        throw new DomainError(
            "Cannot add ticket tiers after publishing.",
            "INVALID_STATE"
        );
    }

    name = requireText(name, "Tier name");

    if (
        !Number.isSafeInteger(priceCents) ||
        priceCents < 0
    ) {
        throw new DomainError(
            "Ticket price must be a non-negative integer in minor currency units.",
            "VALIDATION"
        );
    }

    requirePositiveInteger(capacity, "Ticket capacity");

    // Prevent duplicate tier names within an event.
    const duplicate = event.tierIds.some((id) => {
        const existingTier = store.tiers.get(id);

        return (
            existingTier.name.toLowerCase() === name.toLowerCase()
        );
    });

    if (duplicate) {
        throw new DomainError(
            `The event already has a "${name}" tier.`,
            "DUPLICATE_TIER"
        );
    }

    const tier = {
        id: newId(),
        eventId,
        name,
        priceCents,
        capacity,
        available: capacity
    };

    store.tiers.set(tier.id, tier);
    event.tierIds.push(tier.id);

    // Each tier has its own FIFO waitlist.
    store.waitlists.set(tier.id, new Queue());

    return tier;
}

// Publish an event after its ticket tiers have been created.
export function publishEvent(store, eventId) {
    const event = getEvent(store, eventId);

    if (event.published) {
        throw new DomainError(
            "This event is already published.",
            "INVALID_STATE"
        );
    }

    if (event.tierIds.length === 0) {
        throw new DomainError(
            "Add at least one ticket tier before publishing.",
            "INVALID_STATE"
        );
    }

    event.published = true;

    return event;
}

//Unpublish an event
export function unpublishEvent(store, eventId) {
    const event = getEvent(store, eventId);

    if (!event.published) {
        throw new DomainError(
            "This event is already unpublished.",
            "INVALID_STATE"
        );
    }

    event.published = false;

    return event;
}

//List all events
export function listEventSummaries(
    store,
    { publishedOnly = true } = {}
) {
    const events = [];

    for (const event of store.events.values()) {
        if (publishedOnly && !event.published) {
            continue;
        }

        const tiers = event.tierIds.map((tierId) => {
            const tier = getTier(store, tierId);

            return {
                id: tier.id,
                name: tier.name,
                priceCents: tier.priceCents,
                capacity: tier.capacity,
                available: tier.available
            };
        });

        const prices = tiers.map((tier) => tier.priceCents);

        const cheapestTierPriceCents =
            prices.length > 0 ? Math.min(...prices) : null;

        const availableTickets = tiers.reduce(
            (total, tier) => total + tier.available,
            0
        );

        events.push({
            id: event.id,
            title: event.title,
            city: event.city,
            venue: event.venue,
            date: event.date,
            published: event.published,
            tiers,
            cheapestTierPriceCents,
            availableTickets
        });
    }

    return events;
}



// Book tickets.
export function bookTickets(
    store,
    { eventId, tierId, customerName, quantity }
) {
    const event = getEvent(store, eventId);
    const tier = getTier(store, tierId);

    customerName = requireText(customerName, "Customer name");

    requirePositiveInteger(quantity, "Ticket quantity");

    if (quantity <1 || quantity > 10) {
        throw new DomainError(
            "booking quantity must be between 1 and 10 tickets.",
            "VALIDATION"
        );
    }

    if (tier.eventId !== event.id) {
        throw new DomainError(
            "This ticket tier does not belong to the selected event.",
            "VALIDATION"
        );
    }

    if (!event.published) {
        throw new DomainError(
            "This event is not open for bookings.",
            "INVALID_STATE"
        );
    }

    // Check capacity before changing anything.
    if (tier.available < quantity) {
        throw new DomainError(
            `Only ${tier.available} ticket(s) remain.`,
            "SOLD_OUT"
        );
    }

    const booking = {
        id: newId(),
        reference: newReference(),
        eventId,
        tierId,
        customerName,
        quantity,
        totalPriceCents: tier.priceCents * quantity,
        status: "PENDING",
        createdAt: new Date().toISOString()
    };

    // Avoid accidentally overwriting an existing booking.
    if (store.bookingsByReference.has(booking.reference)) {
        throw new DomainError(
            "Could not generate a unique booking reference.",
            "REFERENCE_COLLISION"
        );
    }

    // Mutate state only after validation succeeds.
    tier.available -= quantity;

    store.bookingsByReference.set(
        booking.reference,
        booking
    );

    return booking;
}

// Find a booking using its reference code.
export function findBookingByReference(store, reference) {
    reference = requireText(reference, "Booking reference");

    const booking = store.bookingsByReference.get(
        reference.trim().toUpperCase()
    );

    if (!booking) {
        throw new DomainError(
            `Booking "${reference}" was not found.`,
            "NOT_FOUND"
        );
    }

    return booking;
}

// Cancel a booking and release its tickets.
export function cancelBooking(store, reference) {
    const booking = findBookingByReference(store, reference);

    if (booking.status !== "CONFIRMED" && 
        booking.status !== "PENDING"
    ) {
        throw new DomainError(
            "Only confirmed bookings can be cancelled.",
            "INVALID_STATE"
        );
    }

    const tier = getTier(store, booking.tierId);

    booking.status = "CANCELLED";
    booking.cancelledAt = new Date().toISOString();

    tier.available += booking.quantity;

    return booking;
}

// Add a customer to a tier's waiting list.
export function joinWaitlist(
    store,
    { eventId, tierId, customerName, quantity }
) {
    const event = getEvent(store, eventId);
    const tier = getTier(store, tierId);

    customerName = requireText(customerName, "Customer name");

    requirePositiveInteger(quantity, "Ticket quantity");

    if (quantity > 10) {
        throw new DomainError(
            "You can request a maximum of 10 tickets.",
            "VALIDATION"
        );
    }

    if (tier.eventId !== event.id) {
        throw new DomainError(
            "This ticket tier does not belong to the selected event.",
            "VALIDATION"
        );
    }

    if (!event.published) {
        throw new DomainError(
            "This event is not published.",
            "INVALID_STATE"
        );
    }

    if (tier.available > 0) {
        throw new DomainError(
            "Tickets are available. Book directly instead.",
            "TICKETS_AVAILABLE"
        );
    }

    const entry = {
        id: newId(),
        eventId,
        tierId,
        customerName,
        quantity,
        joinedAt: new Date().toISOString()
    };

    store.waitlists.get(tierId).enqueue(entry);

    return entry;
}

// Promote the next eligible customer from the waiting list.
export function promoteNextWaitlistEntry(store, tierId) {
    const tier = getTier(store, tierId);
    const queue = store.waitlists.get(tierId);

    if (!queue || queue.isEmpty()) {
        return null;
    }

    const nextCustomer = queue.peek();

    // FIFO means we do not skip the first person.
    if (tier.available < nextCustomer.quantity) {
        return null;
    }

    // Create the booking before removing the queue entry.
    const booking = bookTickets(store, {
        eventId: nextCustomer.eventId,
        tierId: nextCustomer.tierId,
        customerName: nextCustomer.customerName,
        quantity: nextCustomer.quantity
    });

    queue.dequeue();

    return {
        customerName: nextCustomer.customerName,
        booking
    };
}