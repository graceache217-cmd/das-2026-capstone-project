import { DomainError } from "../errors.js";
import { mergeSort } from "./sorting.js";

// Validate date strings.
function validateDate(value, fieldName) {
    if (typeof value !== "string") {
        throw new DomainError(
            `${fieldName} must be a valid date.`,
            "VALIDATION"
        );
    }

    // Accept YYYY-MM-DD or ISO date-time strings.
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/;
    const dateTime =
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/;

    const match = dateOnly.exec(value);

    if (!match && !dateTime.test(value)) {
        throw new DomainError(
            `${fieldName} must be a valid ISO date.`,
            "VALIDATION"
        );
    }

    if (match) {
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);

        const parsed = new Date(Date.UTC(year, month - 1, day));

        if (
            parsed.getUTCFullYear() !== year ||
            parsed.getUTCMonth() !== month - 1 ||
            parsed.getUTCDate() !== day
        ) {
            throw new DomainError(
                `${fieldName} is not a valid calendar date.`,
                "VALIDATION"
            );
        }
    } else if (Number.isNaN(Date.parse(value))) {
        throw new DomainError(
            `${fieldName} is not a valid date.`,
            "VALIDATION"
        );
    }

    return value;
}

// Convert date values into timestamps.
function getTimestamp(value, isEndDate = false) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return Date.parse(
            `${value}T${isEndDate ? "23:59:59.999" : "00:00:00.000"}Z`
        );
    }

    return Date.parse(value);
}

// Filter events using search criteria.
export function filterEvents(
    summaries,
    {
        q,
        city,
        from,
        to,
        maxPriceCents,
        onlyAvailable
    } = {}
) {
    if (!Array.isArray(summaries)) {
        throw new DomainError(
            "Event summaries must be an array.",
            "VALIDATION"
        );
    }

    if (q !== undefined && typeof q !== "string") {
        throw new DomainError(
            "Search query must be text.",
            "VALIDATION"
        );
    }

    if (city !== undefined && typeof city !== "string") {
        throw new DomainError(
            "City must be text.",
            "VALIDATION"
        );
    }

    if (
        maxPriceCents !== undefined &&
        (!Number.isSafeInteger(maxPriceCents) || maxPriceCents < 0)
    ) {
        throw new DomainError(
            "Maximum price must be a non-negative whole number.",
            "VALIDATION"
        );
    }

    if (
        onlyAvailable !== undefined &&
        typeof onlyAvailable !== "boolean"
    ) {
        throw new DomainError(
            "onlyAvailable must be true or false.",
            "VALIDATION"
        );
    }

    if (from !== undefined) {
        validateDate(from, "Start date");
    }

    if (to !== undefined) {
        validateDate(to, "End date");
    }

    const fromTimestamp =
        from !== undefined ? getTimestamp(from) : null;

    const toTimestamp =
        to !== undefined ? getTimestamp(to, true) : null;

    if (
        fromTimestamp !== null &&
        toTimestamp !== null &&
        fromTimestamp > toTimestamp
    ) {
        throw new DomainError(
            "Start date cannot be after end date.",
            "VALIDATION"
        );
    }

    const query = q?.trim().toLowerCase();
    const selectedCity = city?.trim().toLowerCase();

    return summaries.filter((event) => {
        // Search title or venue.
        if (
            query &&
            !event.title.toLowerCase().includes(query) &&
            !event.venue.toLowerCase().includes(query)
        ) {
            return false;
        }

        // Filter by city.
        if (
            selectedCity &&
            event.city.toLowerCase() !== selectedCity
        ) {
            return false;
        }

        // Filter by date.
        if (from !== undefined || to !== undefined) {
            const eventTimestamp = getTimestamp(event.date);

            if (
                fromTimestamp !== null &&
                eventTimestamp < fromTimestamp
            ) {
                return false;
            }

            if (
                toTimestamp !== null &&
                eventTimestamp > toTimestamp
            ) {
                return false;
            }
        }

        // Filter by maximum ticket price.
        if (maxPriceCents !== undefined) {
            if (
                event.cheapestTierPriceCents === null ||
                event.cheapestTierPriceCents === undefined ||
                event.cheapestTierPriceCents > maxPriceCents
            ) {
                return false;
            }
        }

        // Exclude events with no available tickets.
        if (
            onlyAvailable === true &&
            event.availableTickets <= 0
        ) {
            return false;
        }

        return true;
    });
}

// Sort events.
export function sortEvents(summaries, sortBy = "date") {
    if (!Array.isArray(summaries)) {
        throw new DomainError(
            "Event summaries must be an array.",
            "VALIDATION"
        );
    }

    const validSortOptions = [
        "date",
        "price",
        "availability"
    ];

    if (!validSortOptions.includes(sortBy)) {
        throw new DomainError(
            `Unknown sorting option: ${sortBy}`,
            "VALIDATION"
        );
    }

    function compareTitles(a, b) {
        const titleComparison = a.title.localeCompare(
            b.title,
            undefined,
            { sensitivity: "base" }
        );

        if (titleComparison !== 0) {
            return titleComparison;
        }

        return a.id.localeCompare(b.id);
    }

    function compareEvents(a, b) {
        let result = 0;

        if (sortBy === "date") {
            result = a.date.localeCompare(b.date);
        }

        if (sortBy === "price") {
            const priceA = a.cheapestTierPriceCents;
            const priceB = b.cheapestTierPriceCents;

            if (priceA === null || priceA === undefined) {
                result =
                    priceB === null || priceB === undefined ? 0 : 1;
            } else if (priceB === null || priceB === undefined) {
                result = -1;
            } else {
                result = priceA - priceB;
            }
        }

        if (sortBy === "availability") {
            result = b.availableTickets - a.availableTickets;
        }

        // Break ties by title, then ID.
        if (result === 0) {
            result = compareTitles(a, b);
        }

        return result;
    }

    return mergeSort(summaries, compareEvents);
}

// Filter first, then sort.
export function searchEvents(
    summaries,
    criteria = {},
    sortBy = "date"
) {
    const filteredEvents = filterEvents(
        summaries,
        criteria
    );

    return sortEvents(filteredEvents, sortBy);
}