import { listEvents } from "../api.js";
import { el, formatMoney } from "../ui.js";

let allEvents = [];

function displayEvents(events) {
    const eventList = document.querySelector("#event-list");

    eventList.replaceChildren();

    if (events.length === 0) {
        eventList.append(
            el("p", {}, ["No events found."])
        );
        return;
    }

    for (const event of events) {
        const eventCard = el("article", {}, [
            el("h2", {}, [event.title]),
            el("p", {}, [`${event.city} — ${event.venue}`]),
            el("p", {}, [event.date]),
            el("p", {}, [
         `From ${formatMoney(event.cheapestTierPriceCents)}`]),
            el("a", { href: `event.html?id=${event.id}` }, ["View details"])
        ]);

        eventList.append(eventCard);
    }
}

async function showEvents() {
    const eventList = document.querySelector("#event-list");

    eventList.replaceChildren(
        el("p", {}, ["Loading events..."])
    );

    allEvents = await listEvents();

    displayEvents(allEvents);
}

const searchInput = document.querySelector("#event-search");
const cityFilter = document.querySelector("#city-filter");
const maxPriceInput = document.querySelector("#max-price");
const sortSelect = document.querySelector("#sort-events");

function applyFilters() {
    const searchTerm = searchInput.value.trim().toLowerCase();
    const selectedCity = cityFilter.value.toLowerCase();
    const maxPrice = maxPriceInput.value.trim() === ""
    ? null
    : Number(maxPriceInput.value) * 100;

    const filteredEvents = allEvents.filter(event => {
    const matchesSearch =
        event.title.toLowerCase().includes(searchTerm) ||
        event.venue.toLowerCase().includes(searchTerm);

     const matchesCity =
        !selectedCity ||
        event.city.toLowerCase() === selectedCity;

     const matchesPrice =
        maxPrice === null ||
        (
            event.cheapestTierPriceCents !== null &&
            event.cheapestTierPriceCents <= maxPrice
        );

     return matchesSearch && matchesCity && matchesPrice;
    });
    
   const sortBy = sortSelect.value;

  filteredEvents.sort((a, b) => {
    if (sortBy === "date") {
        return new Date(a.date) - new Date(b.date);
    }

    if (sortBy === "price") {
        return a.cheapestTierPriceCents - b.cheapestTierPriceCents;
    }

    if (sortBy === "availability") {
        return b.availableTickets - a.availableTickets;
    }

    return 0;
});

displayEvents(filteredEvents);
}

searchInput.addEventListener("input", applyFilters);
cityFilter.addEventListener("change", applyFilters);
maxPriceInput.addEventListener("input", applyFilters);
sortSelect.addEventListener("change", applyFilters);

showEvents().catch(error => {
    const eventList = document.querySelector("#event-list");

    eventList.replaceChildren(
        el("p", {}, [`Unable to load events: ${error.message}`])
    );
});