import { getToken } from "./session.js";

const API_BASE = "/api";

async function apiRequest(path, options = {}) {
    const token = getToken();

    const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...options.headers
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.error?.message || `Request failed (${response.status})`
        );
    }

    return data;
}

export async function checkInTicket({ eventId, token }) {
    return apiRequest("/checkin", {
        method: "POST",
        body: JSON.stringify({ eventId, token })
    });
}

export async function listEvents() {
    return apiRequest("/events");
}

export async function getEvent(id) {
    return apiRequest(`/events/${encodeURIComponent(id)}`);
}

export async function createBooking({
    eventId,
    tierId,
    customerName,
    quantity
}) {
    return apiRequest("/bookings", {
        method: "POST",
        body: JSON.stringify({
            eventId,
            tierId,
            customerName,
            quantity
        })
    });
}

export async function pay(reference, { decline = false } = {}) {
    return apiRequest(
        `/bookings/${encodeURIComponent(reference)}/pay`,
        {
            method: "POST",
            body: JSON.stringify({ decline })
        }
    );
}

export async function cancelBooking(reference) {
    return apiRequest(
        `/bookings/${encodeURIComponent(reference)}/cancel`,
        { method: "POST" }
    );
}

export async function getCancellationPreview(reference) {
    return apiRequest(
        `/bookings/${encodeURIComponent(reference)}/cancellation-preview`
    );
}

export async function signup(details) {
    return apiRequest("/auth/signup", {
        method: "POST",
        body: JSON.stringify(details)
    });
}

export async function login(credentials) {
    return apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify(credentials)
    });
}

export async function getMyBookings() {
    return apiRequest("/bookings");
}

export async function getCurrentUser() {
    return apiRequest("/auth/me");
}

export async function getOrganizerEvents() {
    return apiRequest("/organizer/events");
}

export async function createEvent(details) {
    return apiRequest("/events", {
        method: "POST",
        body: JSON.stringify(details)
    });
}

export async function addTicketTier(eventId, details) {
    return apiRequest(
        `/events/${encodeURIComponent(eventId)}/tiers`,
        {
            method: "POST",
            body: JSON.stringify(details)
        }
    );
}

export async function publishEvent(eventId) {
    return apiRequest(
        `/events/${encodeURIComponent(eventId)}/publish`,
        {
            method: "POST"
        }
    );
}

export async function joinWaitlist({ eventId, tierId, quantity }) {
    return apiRequest("/waitlist", {
        method: "POST",
        body: JSON.stringify({ eventId, tierId, quantity })
    });
}

export async function getMyWaitlist() {
    return apiRequest("/waitlist");
}

export async function acceptWaitlistOffer(offerId) {
    return apiRequest(
        `/waitlist/offers/${encodeURIComponent(offerId)}/accept`,
        { method: "POST" }
    );
}