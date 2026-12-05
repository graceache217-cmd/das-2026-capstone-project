# Build 4 API examples

Start the server in one terminal:

```bash
npm start
```

The examples use `http://localhost:3000`. The temporary user identity is sent
with `x-user-id`; Build 7 will replace this with real authentication.

## 1. Create an event

```bash
curl -X POST http://localhost:3000/api/events \
  -H "Content-Type: application/json" \
  -H "x-user-id: organizer-1" \
  -d '{"title":"Akure Jazz Night","city":"Akure","venue":"Civic Centre","date":"2026-12-05"}'
```

Copy the returned event `id` for the next calls.

## 2. Add a ticket tier

```bash
curl -X POST http://localhost:3000/api/events/EVENT_ID/tiers \
  -H "Content-Type: application/json" \
  -H "x-user-id: organizer-1" \
  -d '{"name":"General","priceCents":250000,"capacity":100}'
```

Copy the returned tier `id`.

## 3. Publish the event

```bash
curl -X POST http://localhost:3000/api/events/EVENT_ID/publish \
  -H "x-user-id: organizer-1"
```

## 4. Search published events

```bash
curl "http://localhost:3000/api/events?q=jazz&city=Akure&sortBy=price&onlyAvailable=true"
```

## 5. Book tickets

```bash
curl -X POST http://localhost:3000/api/bookings \
  -H "Content-Type: application/json" \
  -H "x-user-id: attendee-1" \
  -d '{"eventId":"EVENT_ID","tierId":"TIER_ID","customerName":"Grace","quantity":2}'
```

Copy the returned booking `reference`.

## 6. Pay for the booking

Successful mock payment:

```bash
curl -X POST http://localhost:3000/api/bookings/BOOKING_REFERENCE/pay \
  -H "Content-Type: application/json" \
  -H "x-user-id: attendee-1" \
  -d '{"decline":false}'
```

To simulate a declined payment (the booking remains pending and can be retried):

```bash
curl -X POST http://localhost:3000/api/bookings/BOOKING_REFERENCE/pay \
  -H "Content-Type: application/json" \
  -H "x-user-id: attendee-1" \
  -d '{"decline":true}'
```

## 7. Cancel an unpaid booking

```bash
curl -X POST http://localhost:3000/api/bookings/BOOKING_REFERENCE/cancel \
  -H "x-user-id: attendee-1"
```

Only the booking owner can pay for or cancel their booking. The mock payment
endpoint accepts a decline flag, not a card number.

## 8. Unpublish an event

```bash
curl -X POST http://localhost:3000/api/events/EVENT_ID/unpublish \
  -H "x-user-id: organizer-1"
```
