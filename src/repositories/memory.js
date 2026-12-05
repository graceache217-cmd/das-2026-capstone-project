// In-memory persistence. The repository exposes async methods so services do
// not depend on Maps or on this storage implementation.
function copyEvent(event) {
    return event ? { ...event, tierIds: [...event.tierIds] } : null;
}

function copyRecord(record) {
    return record ? { ...record } : null;
}

export function createMemoryRepository() {
    const events = new Map();
    const tiers = new Map();
    const bookings = new Map();
    const users = new Map();
    const waitlistEntries = new Map();
    const waitlistOffers = new Map();

    return Object.freeze({
        async getUser(id) {
            return copyRecord(users.get(id));
        },

        async getUserByEmail(email) {
            const user = [...users.values()].find(
                (item) => item.email === email
            );

            return copyRecord(user);
        },

        async saveUser(user) {
            const saved = copyRecord(user);
            users.set(saved.id, saved);
            return copyRecord(saved);
        },
        async getEvent(id) { return copyEvent(events.get(id)); },
        async listEvents() { return [...events.values()].map(copyEvent); },
        async saveEvent(event) {
            const saved = copyEvent(event);
            events.set(saved.id, saved);
            return copyEvent(saved);
       },

          async getTier(id) { return copyRecord(tiers.get(id)); },
          async listTiersByEvent(eventId) {
            return [...tiers.values()]
                .filter((tier) => tier.eventId === eventId)
                .map(copyRecord);
             },
             async saveTier(tier) {
            const saved = copyRecord(tier);
            tiers.set(saved.id, saved);
            return copyRecord(saved);
            },

         async reserveTickets(tierId, quantity) {
         const tier = tiers.get(tierId);

         if (!tier || tier.available < quantity) {
         return false;
         }

          tier.available -= quantity;
         return true;
         },

         async releaseTickets(tierId, quantity) {
         const tier = tiers.get(tierId);

          if (!tier || tier.available + quantity > tier.capacity) {
         return false;
         }

         tier.available += quantity;
         return true;
         },

         async getBooking(reference) {
            return copyRecord(bookings.get(String(reference).toUpperCase()));
         },
         async saveBooking(booking) {
            const saved = copyRecord(booking);
            bookings.set(saved.reference.toUpperCase(), saved);
            return copyRecord(saved);
         },

         async updateBookingIfStatus(reference, expectedStatus, updates) {
         const key = String(reference).toUpperCase();
         const booking = bookings.get(key);

         if (!booking || booking.status !== expectedStatus) {
         return false;
         }

         const updated = {
         ...booking,
         ...updates
         };

         bookings.set(key, updated);
          return copyRecord(updated);
          },

          async checkInBookingAtomic(reference, eventId, checkedInAt) {
         const key = String(reference).toUpperCase();
         const booking = bookings.get(key);

         if (
         !booking ||
         booking.eventId !== eventId ||
         booking.status !== "paid"
         ) {
         return null;
         }

         const updated = {
          ...booking,
         status: "checked_in",
         checkedInAt
         };

         bookings.set(key, updated);

         return copyRecord(updated);
         },

          async saveWaitlistEntry(entry) {
            const saved = copyRecord(entry);
            waitlistEntries.set(saved.id, saved);
            return copyRecord(saved);
         },

         async getWaitlistEntry(id) {
            return copyRecord(waitlistEntries.get(id));
         },

         async findWaitlistEntry(tierId, userId) {
            const entry = [...waitlistEntries.values()].find(
                item => item.tierId === tierId &&
                    item.userId === userId &&
                    (item.status === "waiting" || item.status === "offered")
            );
            return copyRecord(entry);
         },

         async listWaitlistEntriesByTier(tierId) {
            return [...waitlistEntries.values()]
                .filter(item =>
                    item.tierId === tierId &&
                    item.status === "waiting"
                )
                .sort((a, b) =>
                    a.createdAt.localeCompare(b.createdAt)
                )
                .map(copyRecord);
            },

            async listOfferedWaitlistEntriesByTier(tierId) {
            return [...waitlistEntries.values()]
                .filter(item =>
                    item.tierId === tierId &&
                    item.status === "offered"
                )
                .map(copyRecord);
            },

            async listWaitlistEntriesByUser(userId) {
         return [...waitlistEntries.values()]
         .filter(item => item.userId === userId)
         .map(entry => ({
            ...copyRecord(entry),
            offer: copyRecord(
                [...waitlistOffers.values()].find(
                    item => item.waitlistEntryId === entry.id
                )
            )
         }));
         },

         async updateWaitlistEntryIfStatus(id, expectedStatus, updates) {
            const entry = waitlistEntries.get(id);

            if (!entry || entry.status !== expectedStatus) {
                return null;
            }

            const updated = { ...entry, ...updates };
            waitlistEntries.set(id, updated);
            return copyRecord(updated);
         },

         async saveWaitlistOffer(offer) {
            const saved = copyRecord(offer);
            waitlistOffers.set(saved.id, saved);
            return copyRecord(saved);
         },

         async getWaitlistOffer(id) {
            return copyRecord(waitlistOffers.get(id));
         },

         async getPendingWaitlistOffer(entryId) {
            const offer = [...waitlistOffers.values()].find(
                item =>
                    item.waitlistEntryId === entryId &&
                    item.status === "pending"
            );
            return copyRecord(offer);
         },

         async updateWaitlistOfferIfStatus(id, expectedStatus, updates) {
            const offer = waitlistOffers.get(id);

            if (!offer || offer.status !== expectedStatus) {
                return null;
            }

            const updated = { ...offer, ...updates };
            waitlistOffers.set(id, updated);
            return copyRecord(updated);
         },

         async listBookings() { return [...bookings.values()].map(copyRecord); }
    });
}
