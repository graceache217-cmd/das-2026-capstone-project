import { DomainError } from "../errors.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export function calculateRefund({ amountCents, startsAt, now }) {
    if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
        throw new DomainError(
            "Refund amount must be a non-negative whole number.",
            "VALIDATION"
        );
    }

    const eventTime = new Date(startsAt).getTime();
    const currentTime = new Date(now).getTime();

    if (!Number.isFinite(eventTime) || !Number.isFinite(currentTime)) {
        throw new DomainError("Invalid event or current date.", "VALIDATION");
    }

    const timeRemaining = eventTime - currentTime;

    if (timeRemaining <= 0) {
        throw new DomainError(
            "This event has already started.",
            "EVENT_STARTED"
        );
    }

    if (timeRemaining >= 7 * DAY_MS) {
        return amountCents;
    }

    if (timeRemaining >= 2 * DAY_MS) {
        return Math.floor(amountCents * 0.5);
    }

    return 0;
}