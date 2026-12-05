import {
    getOrganizerEvents,
    createEvent,
    addTicketTier,
    publishEvent
} from "../api.js";

import { getToken, getUser } from "../session.js";
import { el, formatMoney } from "../ui.js";

const eventForm = document.querySelector("#event-form");
const eventsSection = document.querySelector("#organizer-events");
const message = document.querySelector("#organizer-message");

async function loadEvents() {
    eventsSection.replaceChildren(
        el("h2", {}, ["Your Events"]),
        el("p", {}, ["Loading your events..."])
    );

    const events = await getOrganizerEvents();

    eventsSection.replaceChildren(
        el("h2", {}, ["Your Events"])
    );

    if (events.length === 0) {
        eventsSection.append(
            el("p", {}, ["You haven't created any events yet."])
        );
        return;
    }

    for (const event of events) {
        const tierDetails = event.tiers.map(tier =>
            el("p", {}, [
                `${tier.name}: ${formatMoney(tier.priceCents)} — ${tier.available} available`
            ])
        );

        const tierForm = el("form", {}, [
            el("h4", {}, ["Add Ticket Tier"]),

            el("label", {}, ["Tier name"]),
            el("input", {
                name: "name",
                required: true,
                placeholder: "e.g. Regular"
            }),

            el("label", {}, ["Price in naira"]),
            el("input", {
                name: "price",
                type: "number",
                min: "0",
                required: true
            }),

            el("label", {}, ["Ticket capacity"]),
            el("input", {
                name: "capacity",
                type: "number",
                min: "1",
                required: true
            }),

            el("button", {
                type: "submit"
            }, ["Add Tier"])
        ]);

        tierForm.addEventListener("submit", async (submitEvent) => {
            submitEvent.preventDefault();

            const formData = new FormData(tierForm);

            try {
                message.textContent = "Adding ticket tier...";

                await addTicketTier(event.id, {
                    name: formData.get("name"),
                    priceCents: Math.round(
                        Number(formData.get("price")) * 100
                    ),
                    capacity: Number(formData.get("capacity"))
                });

                message.textContent = "Ticket tier added successfully.";

                await loadEvents();
            } catch (error) {
                message.textContent = error.message;
            }
        });

        const publishButton = el("button", {
            type: "button",
            disabled: event.published || event.tiers.length === 0,
            onclick: async () => {
                try {
                    message.textContent = "Publishing event...";

                    await publishEvent(event.id);

                    message.textContent = "Event published successfully.";

                    await loadEvents();
                } catch (error) {
                    message.textContent = error.message;
                }
            }
        }, [event.published ? "Published" : "Publish Event"]);

        eventsSection.append(
            el("article", {}, [
                el("h3", {}, [event.title]),
                el("p", {}, [`${event.city} — ${event.venue}`]),
                el("p", {}, [`Date: ${event.date}`]),
                el("p", {}, [
                    `Status: ${event.published ? "Published" : "Unpublished"}`
                ]),
                ...tierDetails,
                ...(event.published ? [] : [tierForm]),
                publishButton
            ])
        );
    }
}

async function startDashboard() {
    if (!getToken()) {
        window.location.href = "login.html";
        return;
    }

    const user = getUser();

    if (!user || user.role !== "organizer") {
        message.textContent = "Only organizers can access this dashboard.";
        eventForm.hidden = true;
        return;
    }

    try {
        await loadEvents();
    } catch (error) {
        message.textContent = error.message;
    }
}

eventForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(eventForm);

    try {
        message.textContent = "Creating event...";

        await createEvent({
            title: formData.get("title"),
            city: formData.get("city"),
            venue: formData.get("venue"),
            date: formData.get("date")
        });

        eventForm.reset();
        message.textContent = "Event created successfully.";

        await loadEvents();
    } catch (error) {
        message.textContent = error.message;
    }
});

startDashboard();