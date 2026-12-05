export function createEvent(
    store,
    { title, city, venue, date }
) {
    title = requireText(title, "Event title");
    city = requireText(city, "City");
    venue = requireText(venue, "Venue");
    date = requireText(date, "Event date");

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