import { DomainError } from "../errors.js";
import { verifyTicketToken } from "../lib/ticketToken.js";
import { now } from "../lib/clock.js";

export function createCheckInService(
    repository,
    { ticketSecret = process.env.TICKET_SECRET } = {}
) {
    return {
        async checkIn({ token, eventId } = {}) {
            if (
                typeof eventId !== "string" ||
                eventId.trim() === ""
            ) {
                throw new DomainError(
                    "A valid event ID is required.",
                    "VALIDATION"
                );
            }

            const payload = verifyTicketToken(token, {
                secret: ticketSecret
            });

            const reference = payload.bookingReference;

            const booking = await repository.checkInBookingAtomic(
                reference,
                eventId.trim(),
                now().toISOString()
            );

            if (booking) {
                return {
                    reference: booking.reference,
                    eventId: booking.eventId,
                    status: "checked_in",
                    checkedInAt: booking.checkedInAt
                };
            }

            const existing = await repository.getBooking(reference);

            if (!existing) {
                throw new DomainError(
                    "Booking not found.",
                    "NOT_FOUND"
                );
            }

            if (existing.eventId !== eventId.trim()) {
                throw new DomainError(
                    "This ticket belongs to another event.",
                    "FORBIDDEN"
                );
            }

            if (existing.status === "checked_in") {
                throw new DomainError(
                    `This ticket was already used at ${existing.checkedInAt}.`,
                    "ALREADY_CHECKED_IN"
                );
            }

            throw new DomainError(
                "This booking is not eligible for check-in.",
                "INVALID_STATE"
            );
        }
    };
}