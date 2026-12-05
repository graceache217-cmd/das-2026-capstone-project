import { DomainError } from "../errors.js";

export const BOOKING_STATES = Object.freeze({
    PENDING: "pending",
    PAID: "paid",
    CANCELLED: "cancelled",
    REFUNDED: "refunded",
    CHECKED_IN: "checked_in"
});

const ALLOWED_TRANSITIONS = Object.freeze({
    [BOOKING_STATES.PENDING]: Object.freeze([
        BOOKING_STATES.PAID,
        BOOKING_STATES.CANCELLED
    ]),
    [BOOKING_STATES.PAID]: Object.freeze([
        BOOKING_STATES.CHECKED_IN,
        BOOKING_STATES.REFUNDED,
        BOOKING_STATES.CANCELLED
    ]),
    [BOOKING_STATES.CANCELLED]: Object.freeze([]),
    [BOOKING_STATES.REFUNDED]: Object.freeze([]),
    [BOOKING_STATES.CHECKED_IN]: Object.freeze([])
});

// Return true only when the requested move is explicitly allowed.
export function canTransition(fromState, toState) {
    return ALLOWED_TRANSITIONS[fromState]?.includes(toState) ?? false;
}

// Validate a transition without changing the booking.
export function assertTransition(fromState, toState) {
    if (!canTransition(fromState, toState)) {
        throw new DomainError(
            `Booking cannot move from "${fromState}" to "${toState}".`,
            "INVALID_TRANSITION"
        );
    }

    return true;
}
