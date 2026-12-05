import { DomainError } from "../errors.js";
import { newId } from "../ids.js";
import { now } from "../lib/clock.js";

const OFFER_DURATION_MS = 15 * 60 * 1000;

function requireUser(userId) {
    if (typeof userId !== "string" || userId.trim() === "") {
        throw new DomainError("The x-user-id header is required.", "UNAUTHENTICATED");
    }

    return userId.trim();
}

export function createWaitlistService(repository, bookingService) {
    async function offerNext(tierId) {
        const entries = await repository.listWaitlistEntriesByTier(tierId);

        for (const entry of entries) {
            const tier = await repository.getTier(tierId);

            if (!tier || tier.available < entry.quantity) {
                return null;
            }

            const reserved = await repository.reserveTickets(
                tierId,
                entry.quantity
            );

            if (!reserved) {
                return null;
            }

            const currentTime = now();

            const offer = {
                id: newId(),
                waitlistEntryId: entry.id,
                quantity: entry.quantity,
                createdAt: currentTime.toISOString(),
                expiresAt: new Date(
                    currentTime.getTime() + OFFER_DURATION_MS
                ).toISOString(),
                status: "pending"
            };

            const updatedEntry =
                await repository.updateWaitlistEntryIfStatus(
                    entry.id,
                    "waiting",
                    { status: "offered" }
                );

            if (!updatedEntry) {
                await repository.releaseTickets(tierId, entry.quantity);
                continue;
            }

            await repository.saveWaitlistOffer(offer);

            return {
                entry: updatedEntry,
                offer
            };
        }

        return null;
    }

    return {
        async listMine(userId) {
         const ownerId = requireUser(userId);
         return repository.listWaitlistEntriesByUser(ownerId);
          },
         async join(input = {}, userId) {
            const ownerId = requireUser(userId);
            const { eventId, tierId, quantity } = input;

            if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
                throw new DomainError(
                    "Ticket quantity must be a whole number from 1 to 10.",
                    "VALIDATION"
                );
            }

            const event = await repository.getEvent(eventId);

            if (!event) {
                throw new DomainError("Event not found.", "NOT_FOUND");
            }

            const tier = await repository.getTier(tierId);

            if (!tier || tier.eventId !== eventId) {
                throw new DomainError("Ticket tier not found.", "NOT_FOUND");
            }

            if (!event.published) {
                throw new DomainError(
                    "This event is not open for bookings.",
                    "INVALID_STATE"
                );
            }

            if (tier.available > 0) {
                throw new DomainError(
                    "This ticket tier is not sold out.",
                    "NOT_SOLD_OUT"
                );
            }

            const existing = await repository.findWaitlistEntry(
                tierId,
                ownerId
            );

            if (existing) {
                throw new DomainError(
                    "You are already on this waitlist.",
                    "ALREADY_ON_WAITLIST"
                );
            }

            const entry = {
                id: newId(),
                eventId,
                tierId,
                userId: ownerId,
                quantity,
                createdAt: now().toISOString(),
                status: "waiting"
            };

            return repository.saveWaitlistEntry(entry);
        },

        async accept(offerId, userId) {
            const ownerId = requireUser(userId);
            const offer = await repository.getWaitlistOffer(offerId);

            if (!offer) {
                throw new DomainError("Waitlist offer not found.", "NOT_FOUND");
            }

            const entry = await repository.getWaitlistEntry(
                offer.waitlistEntryId
            );

            if (!entry || entry.userId !== ownerId) {
                throw new DomainError(
                    "You can only accept your own waitlist offer.",
                    "FORBIDDEN"
                );
            }

            if (offer.status !== "pending" || entry.status !== "offered") {
                throw new DomainError(
                    "This waitlist offer is no longer available.",
                    "OFFER_EXPIRED"
                );
            }

            if (now().getTime() >= new Date(offer.expiresAt).getTime()) {
                await repository.updateWaitlistOfferIfStatus(
                    offer.id,
                    "pending",
                    { status: "expired" }
                );

                await repository.updateWaitlistEntryIfStatus(
                    entry.id,
                    "offered",
                    { status: "expired" }
                );

                await repository.releaseTickets(entry.tierId, offer.quantity);

                await offerNext(entry.tierId);

                throw new DomainError(
                    "This waitlist offer has expired.",
                    "OFFER_EXPIRED"
                );
            }

            const updatedOffer =
                await repository.updateWaitlistOfferIfStatus(
                    offer.id,
                    "pending",
                    { status: "accepted" }
                );

            if (!updatedOffer) {
                throw new DomainError(
                    "This waitlist offer is no longer available.",
                    "OFFER_EXPIRED"
                );
            }

            await repository.updateWaitlistEntryIfStatus(
                entry.id,
                "offered",
                { status: "accepted" }
            );

             const booking = await bookingService.bookTickets({
                eventId: entry.eventId,
                tierId: entry.tierId,
                quantity: entry.quantity,
                customerName: "Waitlist attendee"
            }, ownerId, { seatsAlreadyReserved: true });

            return {
                offer: updatedOffer,
                booking
            };
        },

        async offerAvailableSeats(tierId) {
            return offerNext(tierId);
        },

        async expireOffers() {
            const entries = await repository.listEvents();
            const expired = [];

            for (const event of entries) {
                for (const tierId of event.tierIds) {
                    
                     const waitlist = await repository.listOfferedWaitlistEntriesByTier(tierId);
                    

                    for (const entry of waitlist) {
                        const offer = await repository.getPendingWaitlistOffer(
                            entry.id
                        );

                        if (
                            offer &&
                            now().getTime() >= new Date(offer.expiresAt).getTime()
                        ) {
                            await repository.updateWaitlistOfferIfStatus(
                                offer.id,
                                "pending",
                                { status: "expired" }
                            );

                            await repository.updateWaitlistEntryIfStatus(
                                entry.id,
                                "offered",
                                { status: "expired" }
                            );

                            await repository.releaseTickets(
                                tierId,
                                offer.quantity
                            );

                            expired.push(offer.id);
                            await offerNext(tierId);
                        }
                    }
                }
            }

            return expired;
        }
    };
}