import { getEvent, createBooking, pay, joinWaitlist } from "../api.js";
import { el, formatMoney } from "../ui.js";

const params = new URLSearchParams(window.location.search);
const eventId = params.get("id");

function selectTier(tier) {
    const details = document.querySelector("#event-details");

    document.querySelector("#checkout")?.remove();

    const customerInput = el("input", {
        id: "customer-name",
        type: "text",
        required: true,
        placeholder: "Enter your name"
    });

    const quantityInput = el("input", {
        id: "quantity",
        type: "number",
        min: "1",
        max: String(Math.min(10, tier.available)),
        value: "1",
        required: true
    });

    details.append(
        el("section", { id: "checkout" }, [
            el("h2", {}, [`Book ${tier.name} tickets`]),
            el("label", { htmlFor: "customer-name" }, ["Your name"]),
            customerInput,
            el("label", { htmlFor: "quantity" }, ["Ticket quantity"]),
            quantityInput,
            el("button", {type: "button", onclick: () => bookTier(tier, customerInput, quantityInput)
             }, ["Continue to checkout"])
        ])
    );
}

async function joinTierWaitlist(tier, quantity) {
    try {
        await joinWaitlist({
            eventId,
            tierId: tier.id,
            quantity
         });

         const details = document.querySelector("#event-details");

         details.append(
         el("p", {}, ["You have successfully joined the waitlist."])
         );
         } catch (error) {
        alert(error.message);
    }
}

async function bookTier(tier, customerInput, quantityInput) {
    try {
        const booking = await createBooking({
            eventId,
            tierId: tier.id,
            customerName: customerInput.value,
            quantity: Number(quantityInput.value)
        });

        const details = document.querySelector("#event-details");
        const checkout = el("section", { id: "payment" }, [
            el("h2", {}, ["Checkout"]),
            el("p", {}, [`Booking reference: ${booking.reference}`]),
            el("p", {}, [
                `Total: ${formatMoney(booking.totalPriceCents)}`
            ]),
            el("p", { id: "hold-countdown" }, ["Time remaining: 10:00"]),
            el("input", {id: "decline-payment", type: "checkbox"}),
            el("label", {htmlFor: "decline-payment"}, ["Simulate a declined payment"]),
            el("button", {type: "button", onclick: () => payBooking(booking.reference,
            document.querySelector("#decline-payment").checked)}, ["Pay now"]),
            el("p", { id: "payment-message" }, [""])
        ]);

        details.append(checkout);
        startCountdown(booking.expiresAt);
    } catch (error) {
        alert(error.message);
    }
}

function startCountdown(expiresAt) {
    const countdown = document.querySelector("#hold-countdown");

    const timer = setInterval(() => {
        const remaining = new Date(expiresAt) - Date.now();

        if (remaining <= 0) {
            clearInterval(timer);
            countdown.textContent = "Your seat hold has expired.";
            return;
        }

        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);

        countdown.textContent =
            `Time remaining: ${minutes}:${String(seconds).padStart(2, "0")}`;
    }, 1000);
}

async function payBooking(reference, decline) {
    const paymentMessage = document.querySelector("#payment-message");

    try {
        const booking = await pay(reference, { decline });

        paymentMessage.textContent =
            `Payment successful! Your booking is ${booking.status}.`;
    } catch (error) {
        paymentMessage.textContent =
            error.message === "PAYMENT_DECLINED"
                ? "Payment declined. Please try again."
                : error.message;
    }
}

async function showEvent() {
    const details = document.querySelector("#event-details");

    details.replaceChildren(
        el("p", {}, ["Loading event details..."])
    );

    if (!eventId) {
        throw new Error("No event was selected.");
    }

    const event = await getEvent(eventId);       

    details.replaceChildren();

    details.append(
        el("h2", {}, [event.title]),
        el("p", {}, [`City: ${event.city}`]),
        el("p", {}, [`Venue: ${event.venue}`]),
        el("p", {}, [`Date: ${event.date}`])
    );

    for (const tier of event.tiers) {
    const soldOut = tier.available === 0;

    details.append(
        el("article", {}, [
            el("h3", {}, [tier.name]),
            el("p", {}, [
                `Price: ${formatMoney(tier.priceCents)}`
            ]),
            el("p", {}, [
                soldOut ? "Sold out" : `${tier.available} tickets available`
            ]),
            soldOut
         ? el("button", {
         type: "button",
         onclick: () => joinTierWaitlist(tier, 1)
         }, ["Join waitlist"])
         : el("button", {
         type: "button",
         onclick: () => selectTier(tier)
         }, ["Select ticket"])
         ])
         );
         }
         }

         showEvent().catch(error => {
         const details = document.querySelector("#event-details");

         details.replaceChildren(
         el("p", {}, [error.message])
    );
});