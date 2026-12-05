import {createDatabase} from "../db/connection.js";

function copyRecord(record) {
    return record ? { ...record } : null;
}

function toEvent(row) {
    if (!row) return null;

    return {
        id: row.id,
        title: row.title,
        city: row.city,
        venue: row.venue,
        date: row.date,
        organizerId: row.organizer_id ?? null,
        published: Boolean(row.published),
        tierIds: JSON.parse(row.tier_ids)
    };
}

function toTier(row) {
    if (!row) return null;

    return {
        id: row.id,
        eventId: row.event_id,
        name: row.name,
        priceCents: row.price_cents,
        capacity: row.capacity,
        available: row.capacity - row.sold
    };
}

function toBooking(row) {
    if (!row) return null;

    return {
        id: row.id,
        reference: row.reference,
        userId: row.user_id,
        eventId: row.event_id,
        tierId: row.tier_id,
        customerName: row.customer_name,
        quantity: row.quantity,
        totalPriceCents: row.total_price_cents,
        status: row.status,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        paidAt: row.paid_at,
        cancelledAt: row.cancelled_at,
        refundedAt: row.refunded_at,
        refundAmountCents: row.refund_amount_cents,
        ticketToken: row.ticket_token,
        checkedInAt: row.checked_in_at
        
    };
}

 export function createSQLiteRepository(
    db = createDatabase()) {

     return Object.freeze({ async getUser(id) {
            const row = db.prepare(
                "SELECT * FROM users WHERE id = ?"
            ).get(id);

            if (!row) return null;

            return {
                id: row.id,
                name: row.name,
                email: row.email,
                passwordHash: row.password_hash,
                role: row.role,
                createdAt: row.created_at
            };
        },

        async getUserByEmail(email) {
            const row = db.prepare(
                "SELECT * FROM users WHERE email = ?"
            ).get(email);

            if (!row) return null;

            return {
                id: row.id,
                name: row.name,
                email: row.email,
                passwordHash: row.password_hash,
                role: row.role,
                createdAt: row.created_at
            };
        },

        async saveUser(user) {
            db.prepare(`
                INSERT INTO users (
                    id, name, email, password_hash, role
                )
                VALUES (?, ?, ?, ?, ?)
            `).run(
                user.id,
                user.name,
                user.email,
                user.passwordHash,
                user.role
            );

            return {
                id: user.id,
                name: user.name,
                email: user.email,
                passwordHash: user.passwordHash,
                role: user.role
            };
        },
         async getEvent(id) {
     const row = db.prepare(
        "SELECT * FROM events WHERE id = ?").get(id);

     return toEvent(row);
        },
     async listEvents() {
      const rows = db.prepare("SELECT * FROM events").all();

      return rows.map(toEvent);
     },
      async saveEvent(event) {
      db.prepare(`
        INSERT INTO events (
            id, title, city, venue, date, published, tier_ids, organizer_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            city = excluded.city,
            venue = excluded.venue,
            date = excluded.date,
            published = excluded.published,
            tier_ids = excluded.tier_ids,
            organizer_id = excluded.organizer_id`).run(
          event.id,
          event.title,
          event.city,
          event.venue,
          event.date,
          event.published ? 1 : 0,
          JSON.stringify(event.tierIds),
            event.organizerId ?? null
         );

         return toEvent(
         db.prepare("SELECT * FROM events WHERE id = ?").get(event.id));
         },
         async getTier(id) {
         const row = db.prepare(
         "SELECT * FROM ticket_tiers WHERE id = ?").get(id);

         return toTier(row);
         },
         async listTiersByEvent(eventId) {
         const rows = db.prepare(
         "SELECT * FROM ticket_tiers WHERE event_id = ?").all(eventId);

         return rows.map(toTier);
         },
         async saveTier(tier) {
         const sold = tier.capacity - tier.available;

         db.prepare(`
         INSERT INTO ticket_tiers (
            id, event_id, name, price_cents, capacity, sold)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            price_cents = excluded.price_cents,
            capacity = excluded.capacity,
            sold = excluded.sold`).run(
         tier.id,
         tier.eventId,
         tier.name,
         tier.priceCents,
         tier.capacity,
         sold
         );

         return toTier(
         db.prepare("SELECT * FROM ticket_tiers WHERE id = ?").get(tier.id));
         },

         async reserveTickets(tierId, quantity) {
          const result = db.prepare(`
         UPDATE ticket_tiers
         SET sold = sold + ?
         WHERE id = ? AND sold + ? <= capacity
         `).run(quantity, tierId, quantity);

         return result.changes === 1;
         },

         async releaseTickets(tierId, quantity) {
         const result = db.prepare(`
         UPDATE ticket_tiers
         SET sold = sold - ?
         WHERE id = ? AND sold >= ?
         `).run(quantity, tierId, quantity);

         return result.changes === 1;
         },

          async getBooking(reference) {
         const row = db.prepare(
         "SELECT * FROM bookings WHERE reference = ?"
         ).get(String(reference).toUpperCase());

         return toBooking(row);
         },

         async checkInBookingAtomic(reference, eventId, checkedInAt) {
    const row = db.prepare(`
        UPDATE bookings
        SET status = 'checked_in',
            checked_in_at = ?
        WHERE reference = ?
          AND event_id = ?
          AND status = 'paid'
        RETURNING reference, event_id, status, checked_in_at
    `).get(
        checkedInAt,
        String(reference).toUpperCase(),
        eventId
    );

    if (!row) return null;

    return {
        reference: row.reference,
        eventId: row.event_id,
        status: row.status,
        checkedInAt: row.checked_in_at
    };
},

          async saveBooking(booking) {
         db.prepare(`
         INSERT INTO bookings (
            id, reference, user_id, event_id, tier_id,
            customer_name, quantity, total_price_cents,
            status, created_at, expires_at, paid_at, ticket_token,
            cancelled_at, refunded_at, refund_amount_cents)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(reference) DO UPDATE SET
            status = excluded.status,
            expires_at = excluded.expires_at,
            paid_at = excluded.paid_at,
            ticket_token = excluded.ticket_token,
            cancelled_at = excluded.cancelled_at,
            refunded_at = excluded.refunded_at,
            refund_amount_cents = excluded.refund_amount_cents
         `).run(
         booking.id,
         booking.reference.toUpperCase(),
         booking.userId,
         booking.eventId,
         booking.tierId,
         booking.customerName,
          booking.quantity,
         booking.totalPriceCents,
         booking.status,
         booking.createdAt,
         booking.expiresAt ?? null,
         booking.paidAt ?? null,
         booking.ticketToken ?? null,
         booking.cancelledAt ?? null,
         booking.refundedAt ?? null,
         booking.refundAmountCents ?? null
         );

         return toBooking(
         db.prepare("SELECT * FROM bookings WHERE reference = ?")
            .get(booking.reference.toUpperCase())
         );
         },

         async updateBookingIfStatus(reference, expectedStatus, updates) {
         const key = String(reference).toUpperCase();

         const current = toBooking(
         db.prepare("SELECT * FROM bookings WHERE reference = ?")
            .get(key)
         );

         if (!current || current.status !== expectedStatus) {
         return null;
         }

          const updated = {
         ...current,
         ...updates
         };

         const result = db.prepare(`
         UPDATE bookings
         SET status = ?,
            cancelled_at = ?,
            refunded_at = ?,
            refund_amount_cents = ?
         WHERE reference = ? AND status = ?
         `).run(
         updated.status,
         updated.cancelledAt ?? null,
         updated.refundedAt ?? null,
         updated.refundAmountCents ?? null,
         key,
         expectedStatus
         );

         if (result.changes !== 1) {
         return null;
         }

         return toBooking(
         db.prepare("SELECT * FROM bookings WHERE reference = ?")
            .get(key)
         );
         },

          async listBookings() {
          const rows = db.prepare(
          "SELECT * FROM bookings").all();
          return rows.map(toBooking);
         },
         async saveWaitlistEntry(entry) {
            db.prepare(`
                INSERT INTO waitlist_entries (
                    id, event_id, tier_id, user_id, quantity,
                    created_at, status
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    quantity = excluded.quantity,
                    status = excluded.status
            `).run(
                entry.id,
                entry.eventId,
                entry.tierId,
                entry.userId,
                entry.quantity,
                entry.createdAt,
                entry.status ?? "waiting"
            );

            return this.getWaitlistEntry(entry.id);
         },

         async getWaitlistEntry(id) {
            const row = db.prepare(
                "SELECT * FROM waitlist_entries WHERE id = ?"
            ).get(id);

            if (!row) return null;

            return {
                id: row.id,
                eventId: row.event_id,
                tierId: row.tier_id,
                userId: row.user_id,
                quantity: row.quantity,
                createdAt: row.created_at,
                status: row.status
            };
         },

         async findWaitlistEntry(tierId, userId) {
            const row = db.prepare(`
                SELECT * FROM waitlist_entries
                WHERE tier_id = ? AND user_id = ?
                ORDER BY created_at DESC
                LIMIT 1
            `).get(tierId, userId);

            if (!row) return null;

            return {
                id: row.id,
                eventId: row.event_id,
                tierId: row.tier_id,
                userId: row.user_id,
                quantity: row.quantity,
                createdAt: row.created_at,
                status: row.status
            };
         },

         async listWaitlistEntriesByTier(tierId) {
            const rows = db.prepare(`
                SELECT * FROM waitlist_entries
                WHERE tier_id = ? AND status = 'waiting'
                ORDER BY created_at ASC, rowid ASC
            `).all(tierId);

            return rows.map(row => ({
                id: row.id,
                eventId: row.event_id,
                tierId: row.tier_id,
                userId: row.user_id,
                quantity: row.quantity,
                createdAt: row.created_at,
                status: row.status
            }));
         },

         async listOfferedWaitlistEntriesByTier(tierId) {
            const rows = db.prepare(`
                SELECT * FROM waitlist_entries
                WHERE tier_id = ? AND status = 'offered'
                ORDER BY created_at ASC, rowid ASC
            `).all(tierId);

            return rows.map(row => ({
                id: row.id,
                eventId: row.event_id,
                tierId: row.tier_id,
                userId: row.user_id,
                quantity: row.quantity,
                createdAt: row.created_at,
                status: row.status
            }));
         },

         async listWaitlistEntriesByUser(userId) {
         const rows = db.prepare(`
         SELECT
            e.*,
            o.id AS offer_id,
            o.quantity AS offer_quantity,
            o.created_at AS offer_created_at,
            o.expires_at AS offer_expires_at,
            o.status AS offer_status
         FROM waitlist_entries e
         LEFT JOIN waitlist_offers o
            ON o.waitlist_entry_id = e.id
         WHERE e.user_id = ?
         ORDER BY e.created_at DESC
         `).all(userId);

         return rows.map(row => ({
         id: row.id,
         eventId: row.event_id,
         tierId: row.tier_id,
         userId: row.user_id,
         quantity: row.quantity,
         createdAt: row.created_at,
         status: row.status,
         offer: row.offer_id ? {
            id: row.offer_id,
            waitlistEntryId: row.id,
            quantity: row.offer_quantity,
            createdAt: row.offer_created_at,
            expiresAt: row.offer_expires_at,
            status: row.offer_status
         } : null
         }));
         },

         async updateWaitlistEntryIfStatus(id, expectedStatus, updates) {
            const current = await this.getWaitlistEntry(id);

            if (!current || current.status !== expectedStatus) {
                return null;
            }

            const updated = { ...current, ...updates };

            const result = db.prepare(`
                UPDATE waitlist_entries
                SET status = ?, quantity = ?
                WHERE id = ? AND status = ?
            `).run(
                updated.status,
                updated.quantity,
                id,
                expectedStatus
            );

            if (result.changes !== 1) return null;

            return this.getWaitlistEntry(id);
         },

         async saveWaitlistOffer(offer) {
            db.prepare(`
                INSERT INTO waitlist_offers (
                    id, waitlist_entry_id, quantity,
                    created_at, expires_at, status
                )
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    status = excluded.status
            `).run(
                offer.id,
                offer.waitlistEntryId,
                offer.quantity,
                offer.createdAt,
                offer.expiresAt,
                offer.status ?? "pending"
            );

            return this.getWaitlistOffer(offer.id);
         },

         async getWaitlistOffer(id) {
            const row = db.prepare(
                "SELECT * FROM waitlist_offers WHERE id = ?"
            ).get(id);

            if (!row) return null;

            return {
                id: row.id,
                waitlistEntryId: row.waitlist_entry_id,
                quantity: row.quantity,
                createdAt: row.created_at,
                expiresAt: row.expires_at,
                status: row.status
            };
         },

         async getPendingWaitlistOffer(entryId) {
            const row = db.prepare(`
                SELECT * FROM waitlist_offers
                WHERE waitlist_entry_id = ? AND status = 'pending'
                ORDER BY created_at DESC
                LIMIT 1
            `).get(entryId);

            if (!row) return null;

            return {
                id: row.id,
                waitlistEntryId: row.waitlist_entry_id,
                quantity: row.quantity,
                createdAt: row.created_at,
                expiresAt: row.expires_at,
                status: row.status
            };
         },

         async updateWaitlistOfferIfStatus(id, expectedStatus, updates) {
            const current = await this.getWaitlistOffer(id);

            if (!current || current.status !== expectedStatus) {
                return null;
            }

            const updated = { ...current, ...updates };

            const result = db.prepare(`
                UPDATE waitlist_offers
                SET status = ?
                WHERE id = ? AND status = ?
            `).run(updated.status, id, expectedStatus);

            if (result.changes !== 1) return null;

            return this.getWaitlistOffer(id);
         },

         close() {
            db.close();
        }
           
        
    });
}

