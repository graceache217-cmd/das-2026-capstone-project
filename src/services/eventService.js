import { DomainError } from "../errors.js";
import { newId } from "../ids.js";
import { searchEvents } from "../domain/eventSearch.js";

function requiredText(value, label) {
    if (typeof value !== "string" || value.trim() === "") {
        throw new DomainError(`${label} is required.`, "VALIDATION");
    }
    return value.trim();
}

function validDate(value) {
    const date = requiredText(value, "Event date");
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match) throw new DomainError("Date must use YYYY-MM-DD format.", "VALIDATION");
    const [year, month, day] = match.slice(1).map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
        throw new DomainError("The event date is not a valid calendar date.", "VALIDATION");
    }
    return date;
}

async function requireEvent(repository, eventId, organizerId) {
    const event = await repository.getEvent(eventId);

    if (!event) {
        throw new DomainError(`Event "${eventId}" was not found.`, "NOT_FOUND");
    }

    if (organizerId && event.organizerId !== organizerId) {
        throw new DomainError(
            "You do not have permission to modify this event.",
            "FORBIDDEN"
        );
    }

    return event;
 }

 export function createEventService(repository) {
    return {
        async createEvent(input = {}, organizerId) {
            const event = {
                id: newId(),
                title: requiredText(input.title, "Event title"),
                city: requiredText(input.city, "City"),
                venue: requiredText(input.venue, "Venue"),
                date: validDate(input.date),
                published: false,
                organizerId: organizerId ?? null,
                tierIds: []
            };
            await repository.saveEvent(event);
            return event;
         },

         async addTier(eventId, input = {}, organizerId) {
         const event = await requireEvent(repository, eventId, organizerId);
            if (event.published) throw new DomainError("Cannot add ticket tiers after publishing.", "INVALID_STATE");
            const name = requiredText(input.name, "Tier name");
            const { priceCents, capacity } = input;
            if (!Number.isSafeInteger(priceCents) || priceCents < 0) {
                throw new DomainError("Ticket price must be a non-negative whole number of cents.", "VALIDATION");
            }
            if (!Number.isSafeInteger(capacity) || capacity <= 0) {
                throw new DomainError("Ticket capacity must be a positive integer.", "VALIDATION");
            }
            const existing = await repository.listTiersByEvent(eventId);
            if (existing.some((tier) => tier.name.toLowerCase() === name.toLowerCase())) {
                throw new DomainError(`The event already has a "${name}" tier.`, "DUPLICATE_TIER");
            }
            const tier = { id: newId(), eventId, name, priceCents, capacity, available: capacity };
            await repository.saveTier(tier);
            event.tierIds.push(tier.id);
            await repository.saveEvent(event);
            return tier;
         },

         async publishEvent(eventId, organizerId) {
          const event = await requireEvent(repository, eventId, organizerId);           
            if (event.published) throw new DomainError("This event is already published.", "INVALID_STATE");
            const tiers = await repository.listTiersByEvent(eventId);
            if (tiers.length === 0) throw new DomainError("Add at least one ticket tier before publishing.", "INVALID_STATE");
            event.published = true;
            await repository.saveEvent(event);
            return event;
         },

         async unpublishEvent(eventId, organizerId) {
         const event = await requireEvent(repository, eventId, organizerId);
            
            if (!event.published) throw new DomainError("This event is already unpublished.", "INVALID_STATE");
            event.published = false;
            await repository.saveEvent(event);
            return event;
         },

         async getEvent(eventId) {
          const event = await repository.getEvent(eventId);

          if (!event || !event.published) {
         throw new DomainError("Event not found.", "NOT_FOUND");
         }

         const tiers = await repository.listTiersByEvent(eventId);

         return {
         ...event,
         tiers
         };
         },

         async listEvents(criteria = {}, sortBy = "date") {
            const allEvents = await repository.listEvents();
            const published = allEvents.filter((event) => event.published);
            const summaries = await Promise.all(published.map(async (event) => {
                const tiers = await repository.listTiersByEvent(event.id);
                return {
                    id: event.id,
                    title: event.title,
                    city: event.city,
                    venue: event.venue,
                    date: event.date,
                    published: event.published,
                    tiers,
                    cheapestTierPriceCents: tiers.length ? Math.min(...tiers.map((tier) => tier.priceCents)) : null,
                    availableTickets: tiers.reduce((total, tier) => total + tier.available, 0)
                };
            }));
            return searchEvents(summaries, criteria, sortBy);
        },

        async listOrganizerEvents(organizerId) {
          const allEvents = await repository.listEvents();

            const ownEvents = allEvents.filter(
          event => event.organizerId === organizerId
         );

         return Promise.all(ownEvents.map(async (event) => {
           const tiers = await repository.listTiersByEvent(event.id);

          return {
            ...event,
            tiers
          };
         }));
        },

     
    };
}

