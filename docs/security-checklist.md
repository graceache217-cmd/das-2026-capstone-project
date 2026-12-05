# Build 9 Security Checklist

## Authentication and authorization
- [x] Passwords are stored as hashes.
- [x] Login uses signed authentication tokens.
- [x] Organizer routes require organizer authorization.
- [x] Staff check-in routes require staff authorization.
- [x] Attendees cannot check in tickets.

## Ticket security
- [x] Paid bookings receive signed QR ticket tokens.
- [x] Ticket tokens use HMAC-SHA256.
- [x] Ticket signatures are verified using constant-time comparison.
- [x] Ticket signing uses a separate TICKET_SECRET.
- [x] Forged ticket tokens are rejected.
- [x] Tickets from another event are rejected.
- [x] Cancelled or otherwise ineligible bookings cannot be checked in.
- [x] A ticket cannot be used twice.
- [x] Simultaneous scans allow only one successful check-in.

## HTTP security
- [x] Content Security Policy blocks inline scripts.
- [x] X-Content-Type-Options is set to nosniff.
- [x] Referrer-Policy is configured.
- [x] Login attempts are rate-limited by IP address.
- [x] Check-in attempts are rate-limited by IP address.

## Secrets and configuration
- [x] JWT_SECRET and TICKET_SECRET are separate.
- [x] No production secret is hardcoded.
- [x] .env.example contains variable names without real secrets.
- [x] Environment files and database files are ignored by Git.

## Remaining verification
- [x] Run the complete test suite (132 passed, 0 failed).
- [x] Verify the full organizer-to-attendee-to-staff browser flow (paid QR ticket checked in; duplicate scan rejected).
- [ ] Verify GitHub Actions CI on push and pull requests.
- [x] Review the AI log and document an AI mistake.
