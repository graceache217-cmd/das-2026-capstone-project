import { getMyBookings, getMyWaitlist, acceptWaitlistOffer, cancelBooking, getCancellationPreview, pay } from "../api.js";
import { getToken, clearSession } from "../session.js";
import { el, formatMoney } from "../ui.js";

const ticketsList = document.querySelector("#tickets-list");
const message = document.querySelector("#tickets-message");

async function showTickets() {
    if (!getToken()) {
        window.location.href = "login.html";
        return;
    }

    ticketsList.replaceChildren(
        el("p", {}, ["Loading your tickets..."])
    );

    try {
        const bookings = await getMyBookings();

        ticketsList.replaceChildren();

        if (bookings.length === 0) {
    ticketsList.append(
        el("p", {}, ["You have no bookings yet."])
    );
} else {
   for (const booking of bookings) {
    const card = el("article", {}, [
        el("h2", {}, [`Booking ${booking.reference}`]),
        el("p", {}, [`Event: ${booking.eventId}`]),
        el("p", {}, [`Name: ${booking.customerName}`]),
        el("p", {}, [`Quantity: ${booking.quantity}`]),
        el("p", {}, [
            `Total: ${formatMoney(booking.totalPriceCents)}`
        ]),
        el("p", {}, [`Status: ${booking.status}`])
    ]);

    if (booking.status === "pending") {
    card.append(
        el("button", {
            type: "button",
            onclick: () => payBooking(booking.reference)
        }, ["Pay now"])
    );
}

    if (booking.status === "paid" && booking.ticketToken) {
        const qr = window.qrcode(0, "M");
        qr.addData(booking.ticketToken);
        qr.make();

        const qrImage = el("img", {
            src: qr.createDataURL(5),
            alt: `QR code for booking ${booking.reference}`,
            width: 200,
            height: 200
        });

        card.append(
            el("h3", {}, ["Your ticket QR code"]),
            qrImage,
            el("p", {}, ["Show this code to staff at the event entrance."])
        );
    }
    if (booking.status === "pending" || booking.status === "paid") {
        card.append(
            el("button", {
                type: "button",
                onclick: () => cancelBookingWithPreview(booking.reference)
            }, ["Cancel booking"])
        );
    }

    ticketsList.append(card);
}
}

await showWaitlist();
    } catch (error) {
        message.textContent = error.message;

        if (error.message.toLowerCase().includes("token")) {
            clearSession();
            window.location.href = "login.html";
        }
    }
}

async function showWaitlist() {
    const entries = await getMyWaitlist();

    if (entries.length === 0) {
        ticketsList.append(
            el("p", {}, ["You have no waitlist entries."])
        );
        return;
    }

    for (const entry of entries) {
        const card = el("article", {}, [
            el("h2", {}, ["Waitlist entry"]),
            el("p", {}, [`Event: ${entry.eventId}`]),
            el("p", {}, [`Quantity: ${entry.quantity}`]),
            el("p", {}, [`Status: ${entry.status}`])
        ]);

         if (entry.offer && entry.offer.status === "pending") {
         const countdown = el("p", {}, [""]);

         const acceptButton = el("button", {
         type: "button",
         onclick: () => acceptOffer(entry.offer.id)
         }, ["Accept offer"]);

          let timer = 
          function updateCountdown() {
         const remaining =
            new Date(entry.offer.expiresAt).getTime() - Date.now();

         if (remaining <= 0) {
            countdown.textContent = "This offer has expired.";
            acceptButton.disabled = true;
            clearInterval(timer);
            return;
         }

         const minutes = Math.floor(remaining / 60000);
         const seconds = Math.floor((remaining % 60000) / 1000);
         countdown.textContent =
            `Time remaining: ${minutes}m ${seconds}s`;
    }

    updateCountdown();

    timer = setInterval(updateCountdown, 1000);

    card.append(countdown, acceptButton);
}

        ticketsList.append(card);
    }
}

async function acceptOffer(offerId) {
    try {
        await acceptWaitlistOffer(offerId);

        message.textContent =
            "Waitlist offer accepted. Your booking has been created.";

        await showTickets();
    } catch (error) {
        message.textContent = error.message;
    }
}

async function cancelBookingWithPreview(reference) {
    try {
        const preview = await getCancellationPreview(reference);

        const refundAmount = formatMoney(preview.refundAmountCents);

        const confirmed = window.confirm(
            `Your refund will be ${refundAmount}.\n\nDo you want to cancel this booking?`
        );

        if (!confirmed) return;

        await cancelBooking(reference);

        message.textContent =
            `Booking cancelled. Refund amount: ${refundAmount}.`;

        await showTickets();
    } catch (error) {
        message.textContent = error.message;
    }
}

async function payBooking(reference) {
    try {
        await pay(reference);

        message.textContent = "Payment successful. Your ticket is ready.";

        await showTickets();
    } catch (error) {
        message.textContent = error.message;
    }
}

showTickets();