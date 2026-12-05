import { DomainError } from "../errors.js";
import { newId, newReference } from "../ids.js";
import { assertTransition } from "../domain/bookingStateMachine.js";
import { calculateRefund } from "../domain/refundPolicy.js";
import { now } from "../lib/clock.js";
import { signTicketToken } from "../lib/ticketToken.js";

function requireUser(userId) {
    if (typeof userId !== "string" || userId.trim() === "") {
        throw new DomainError("The x-user-id header is required.", "UNAUTHENTICATED");
    }
    return userId.trim();
}

function domainState(status) {
    return String(status).toLowerCase();
}

async function getBooking(repository, reference) {
    const booking = await repository.getBooking(reference);
    if (!booking) throw new DomainError(`Booking "${reference}" was not found.`, "NOT_FOUND");
    return booking;
}

function assertOwner(booking, userId) {
    if (booking.userId !== userId) {
        throw new DomainError("You can only access your own booking.", "FORBIDDEN");
    }
}

export function createBookingService(
    repository,
    paymentGateway,
    { ticketSecret = process.env.TICKET_SECRET } = {}
) {
    let seatService = null;
    return {
        setSeatService(service) {
            seatService = service;
        },
     
        async getBooking(reference, userId) {
            const ownerId = requireUser(userId);
            const booking = await getBooking(repository, reference);
            assertOwner(booking, ownerId);
            return booking;
        },

        async listBookings(userId) {
            const ownerId = requireUser(userId);
            const bookings = await repository.listBookings();
            return bookings.filter(booking => booking.userId === ownerId);
        },
         async bookTickets(input = {}, userId, { seatsAlreadyReserved = false } = {}) {
            const ownerId = requireUser(userId);
            const { eventId, tierId, quantity } = input;
            if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
                throw new DomainError("Ticket quantity must be a whole number from 1 to 10.", "VALIDATION");
            }
            const event = await repository.getEvent(eventId);
            if (!event) throw new DomainError(`Event "${eventId}" was not found.`, "NOT_FOUND");
            const tier = await repository.getTier(tierId);
            if (!tier) throw new DomainError(`Ticket tier "${tierId}" was not found.`, "NOT_FOUND");
            if (tier.eventId !== event.id) throw new DomainError("This ticket tier does not belong to the selected event.", "VALIDATION");
            if (!event.published) throw new DomainError("This event is not open for bookings.", "INVALID_STATE");
            if (!seatsAlreadyReserved && tier.available < quantity) {
         throw new DomainError(`Only ${tier.available} ticket(s) remain.`, "SOLD_OUT");}
            const reference = newReference();
            if (await repository.getBooking(reference)) throw new DomainError("Could not generate a unique booking reference.", "REFERENCE_COLLISION");
            const booking = {
                id: newId(), reference, eventId, tierId,
                customerName: typeof input.customerName === "string" ? input.customerName.trim() : "",
                userId: ownerId,
                quantity,
                totalPriceCents: tier.priceCents * quantity,
                status: "pending",
                createdAt: now().toISOString(),
                expiresAt: new Date(now().getTime() + 10 * 60 * 1000).toISOString()
                
            };
            if (!booking.customerName) throw new DomainError("Customer name is required.", "VALIDATION");
            // Build 5: reserve tickets atomically through the repository.
            if (!seatsAlreadyReserved) {
    const reserved = await repository.reserveTickets(tierId, quantity);

    if (!reserved) {
        throw new DomainError("Not enough tickets available.", "SOLD_OUT");
    }
 }

             
              await repository.saveBooking(booking);
            return booking;
         },

         async pay(reference, userId, { shouldDecline = false } = {}) {
            const ownerId = requireUser(userId);
            const booking = await getBooking(repository, reference);
            assertOwner(booking, ownerId);
            if (
    booking.status === "pending" &&
    booking.expiresAt &&
    new Date(booking.expiresAt).getTime() <= now().getTime()
) {
    throw new DomainError(
        "This booking has expired. You cannot pay for it.",
        "BOOKING_EXPIRED"
    );
}
            // Validate the transition before calling the gateway, so repeat or
            // cancelled payments never reach the payment provider.
            assertTransition(domainState(booking.status), "paid");
            const result = await paymentGateway.charge({
                amountCents: booking.totalPriceCents,
                shouldDecline: shouldDecline === true
            });
            if (result.status !== "succeeded") {
                throw new DomainError("The mock payment was declined. You can try again.", "PAYMENT_DECLINED");
            }
            booking.status = "paid";
            booking.paidAt = new Date().toISOString();
            booking.ticketToken = signTicketToken(booking.reference, {
            secret: ticketSecret
           });
            await repository.saveBooking(booking);
            return booking;
         },

         async getCancellationPreview(reference, userId) {
    const ownerId = requireUser(userId);
    const booking = await getBooking(repository, reference);

    assertOwner(booking, ownerId);

    const status = domainState(booking.status);

    if (status !== "pending" && status !== "paid") {
        throw new DomainError(
            "This booking cannot be cancelled.",
            "INVALID_TRANSITION"
        );
    }

    let refundAmountCents = 0;

    if (status === "paid") {
        const event = await repository.getEvent(booking.eventId);

        if (!event) {
            throw new DomainError(
                "The event was not found.",
                "NOT_FOUND"
            );
        }

        refundAmountCents = calculateRefund({
            amountCents: booking.totalPriceCents,
            startsAt: event.date,
            now: now()
        });
    }

    return {
        reference: booking.reference,
        refundAmountCents
    };
},

         async cancel(reference, userId) {
    const ownerId = requireUser(userId);
    const booking = await getBooking(repository, reference);
    assertOwner(booking, ownerId);

    const status = domainState(booking.status);

    if (status !== "pending" && status !== "paid") {
        throw new DomainError(
            "This booking has already been cancelled or refunded.",
            "INVALID_TRANSITION"
        );
    }

    assertTransition(status, "cancelled");

    const currentTime = now();
    const cancelledAt = currentTime.toISOString();
    let refundAmountCents = 0;

    if (status === "paid") {
        const event = await repository.getEvent(booking.eventId);

        if (!event) {
            throw new DomainError("The event was not found.", "NOT_FOUND");
        }

        refundAmountCents = calculateRefund({
            amountCents: booking.totalPriceCents,
            startsAt: event.date,
            now: currentTime
        });
    }

    const updatedBooking = await repository.updateBookingIfStatus(
        reference,
        status,
        {
            status: "cancelled",
            cancelledAt,
            refundedAt: null,
            refundAmountCents: 0
        }
    );

    if (!updatedBooking) {
        throw new DomainError(
            "This booking has already been changed.",
            "INVALID_TRANSITION"
        );
    }

    if (status === "paid" && refundAmountCents > 0) {
        try {
            const refundResult = await paymentGateway.refund({
                amountCents: refundAmountCents
            });

            if (refundResult.status !== "succeeded") {
                throw new Error("Refund failed.");
            }
        } catch {
            await repository.updateBookingIfStatus(
                reference,
                "cancelled",
                {
                    status: "paid",
                    cancelledAt: null,
                    refundedAt: null,
                    refundAmountCents: null
                }
            );

            throw new DomainError(
                "The refund could not be processed.",
                "REFUND_FAILED"
            );
        }
     }

     if (status === "paid") {
        await repository.updateBookingIfStatus(
            reference,
            "cancelled",
            {
                refundedAt: cancelledAt,
                refundAmountCents
            }
        );
     }

     if (seatService) {
    await seatService.releaseSeats(
        booking.tierId,
        booking.quantity
    );
} else {
    const released = await repository.releaseTickets(
        booking.tierId,
        booking.quantity
    );

    if (!released) {
        throw new DomainError(
            "Could not release the booking's tickets.",
            "INVENTORY_ERROR"
        );
    }
}

        return await repository.getBooking(reference);
      }
    };
};

