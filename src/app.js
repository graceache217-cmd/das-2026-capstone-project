import { createEvent, addTier, publishEvent, bookTickets, 
    findBookingByReference } from "./inventory.js";

const store = {
    events: new Map(),
    tiers: new Map(),
    bookingsByReference: new Map(),
    waitlists: new Map
};

const event = createEvent(store, {
    title: "Tech Conference",
    city: "Akure",
    venue: "FUTA Hall",
    date: "2026-12-15",
    
})

const regularTier = addTier(store, event.id, {
    name: "Regular",
    priceCents: 5000,
    capacity: 100
});

const  vipTier = addTier(store, event.id, {
    name: "VIP",
    priceCents: 12000,
    capacity: 10
});

console.log("Regular Tier:", regularTier);
console.log("VIP Tier:", vipTier)

publishEvent(store, event.id);

console.log("EVENT PUBLISHED!");

// Book 2 Regular tickets
const regularBooking = bookTickets(store, {
    eventId: event.id,
    tierId: regularTier.id,
    customerName: "Beauty",
    quantity: 2
});

console.log("Regular booking successful!");
console.log(regularBooking);


// Book 2 VIP tickets
const vipBooking = bookTickets(store, {
    eventId: event.id,
    tierId: vipTier.id,
    customerName: "Ruth",
    quantity: 2
});

console.log("VIP booking successful!");
console.log(vipBooking);

console.log("Regular tier after booking:", store.tiers.get(regularTier.id));
console.log("VIP tier after booking:", store.tiers.get(vipTier.id));

try {
    bookTickets(store, {
        eventId: event.id,
        tierId: vipTier.id,
        customerName: "Faith",
        quantity: 10
    });
} catch (error) {
    console.log("Booking rejected:", error.message);

}

//test the booking reference

console.log("Regular reference:", regularBooking.reference);
console.log("VIP reference:", vipBooking.reference);
console.log("Are references unique:", regularBooking.reference !== vipBooking.reference);


const foundBooking = findBookingByReference(
    store,
    regularBooking.reference
);

console.log("Found booking:", foundBooking);
console.log(
    "Correct customer:",
    foundBooking.customerName === regularBooking.customerName
);


const draftEvent = createEvent(store, {
    title: "Business Conference",
    date: "2027-01-20",
    city: "Akure",
    venue: "GPM Hall"
});

const draftTier = addTier(store, draftEvent.id, {
    name: "Regular",
    priceCents: 5000,
    capacity: 50
});

try {
    bookTickets(store, {
        eventId: draftEvent.id,
        tierId: draftTier.id,
        customerName: "David",
        quantity: 2
    });
} catch (error) {
    console.log("Unpublished event booking rejected:", error.message);
}