export const events = [
    {
        id: "event-1",
        title: "Akure Tech Conference",
        city: "Akure",
        venue: "FUTA Hall",
        date: "2027-01-20",
        published: true,
        tierIds: ["tier-1", "tier-2"]
    }
];

export const tiers = [
    {
        id: "tier-1",
        eventId: "event-1",
        name: "Regular",
        priceCents: 500000,
        capacity: 100,
        available: 100
    },
    {
        id: "tier-2",
        eventId: "event-1",
        name: "VIP",
        priceCents: 1200000,
        capacity: 10,
        available: 0
    }
];

export const bookings = []