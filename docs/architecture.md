# Build 3 architecture

## 1. Layers and dependencies

```mermaid
flowchart TD
    Client[Browser / HTTP client]
    Routes[Routes]
    Services[Services]
    Rules[Domain rules]
    Repositories[Repositories / in-memory data]
    Client --> Routes
    Routes --> Services
    Services --> Rules
    Services --> Repositories
    Rules --> Repositories
```

- **Routes:** match HTTP methods and paths, validate transport-level input, call services, and format HTTP responses. They must not contain booking or inventory business rules and must not access storage directly.
- **Services:** coordinate a use case by calling domain rules and repositories. They must not depend on HTTP request/response objects or implement persistence details.
- **Rules:** enforce domain invariants such as booking state transitions and ticket limits. They must not know about HTTP, presentation, or infrastructure.
- **Repositories / data:** store and retrieve application data. They must not call routes, services, or domain rules.

Dependencies point downwards only; lower layers never call an upper layer.

## 2. Data model

```mermaid
erDiagram
    USER ||--o{ BOOKING : makes
    EVENT ||--|{ TICKET_TIER : offers
    EVENT ||--o{ BOOKING : receives
    TICKET_TIER ||--o{ BOOKING : selected_for

    USER {
        string id
        string name
        string email
    }
    EVENT {
        string id
        string title
        string city
        string venue
        date date
        boolean published
    }
    TICKET_TIER {
        string id
        string eventId
        string name
        integer priceCents
        integer capacity
        integer available
    }
    BOOKING {
        string id
        string reference
        string eventId
        string tierId
        string customerName
        integer quantity
        integer totalPriceCents
        string status
    }
```

The current Build 1–2 code stores events, ticket tiers and bookings in Maps. It records a customer's name on a booking; a separate persisted `User` entity is part of the conceptual model and is not implemented in this build.

## 3. Booking life cycle

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> paid
    pending --> cancelled
    paid --> checked_in
    paid --> refunded
    paid --> cancelled
    cancelled --> [*]
    refunded --> [*]
    checked_in --> [*]
```

`cancelled`, `refunded` and `checked_in` are final states. No transition leaves them. This build defines and tests the transition rule; payment, check-in and refund workflows are later work.
