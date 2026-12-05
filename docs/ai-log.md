## Build 1

### Prompt 1: Build 1 prompt (docs/build-1.md)
- **What I asked:** Create the domain model for the ticketing capstone in plain JavaScript: event/tier/booking rules, linked-list waitlist queue, Google-style clean ids, a demo story, and a benchmark script. Keep validation strict and use a DomainError with machine-readable codes.
- **What came back:** A set of domain modules with `createStore`, event/tier creation, booking and cancellation logic, FIFO waitlist queue, demo script, and benchmark script together with package.json updates.
- **What was wrong (or "nothing"):** There were a few issues to fix: the initial run had an accidental duplicate `--test-reporter` flag in `package.json`, the queue logic was acceptable but the public demo needed to show the waitlist head correctly, and some validation rules required explicit checks for invalid input. I tightened the test script and verified the demo and the suite both behaved as expected.



# Build 2

## 1. AI assistance received

I used ChatGPT to assist with implementing and debugging the
Build 2 requirements of the Event Ticketing project.

The areas covered included:

- Merge sort implementation.
- Event publishing and unpublishing.
- Event search and filtering.
- Sorting events by date, price and availability.
- Ticket booking and cancellation.
- Automated tests using Node.js test runner.

## 2. Issues identified and corrections made

### Event search tests
Some test expectations were incorrect because events
with equal dates or availability are ordered by title.

I corrected the expected results after reviewing the
sorting rules.

### Test imports
Some test files initially used incorrect import paths.
I corrected the paths to match the project structure.

### Booking status
The initial booking implementation used CONFIRMED.
Build 2 requires new bookings to have PENDING status.

I changed the booking status and reran the tests.

### Booking cancellation
After changing the booking status to PENDING, I updated
the cancellation condition to allow both PENDING and
CONFIRMED bookings to be cancelled.

### Waitlist promotion
I reviewed the promoteNextWaitlistEntry function to
confirm that it creates bookings correctly and removes
customers from the queue only after successful booking.

## 3. Verification

I used `npm test` to run the automated tests.

The tests passed after the corrections.

## 4. Lessons learned

- Always verify AI-generated code before using it.
- Test acceptance criteria individually.
- Understand sorting tie-breakers.
- Check how changes to one function affect other functions.
- Run the complete test suite after making changes.

## 5. Conclusion

AI assistance helped me implement and debug Build 2.
I reviewed the suggested changes, corrected issues and
used automated tests to verify the implementation.

# Build 3

## 1. AI assistance received

I used ChatGPT to help design the architecture, booking state machine and HTTP server skeleton required for Build 3.

## 2. Issues identified and corrections made

The supplied Build 1–2 archive uses a flat `src/` structure rather than `src/domain/`, and its `DomainError` class is in `src/errors.js`. To avoid moving or breaking existing modules, the new state-machine module is placed in `src/domain/` and imports the existing error class. The archive also named its package file `Package.json`; it is normalized to `package.json` so npm can find it on case-sensitive file systems. The existing `start` script pointed to the demonstration app, so it now starts the HTTP server.

## 3. Verification

Build 3 tests were added for every permitted and forbidden booking transition, route matching, a real HTTP request to `/health`, malformed JSON, API 404 responses and static-file serving. Run `npm test` to verify the complete suite in the local development environment.

## 4. Lessons learned

- Keep HTTP routing separate from business rules.
- Model booking status changes as explicit allowed transitions.
- Do not expose server stack traces to HTTP clients.
- Resolve static file paths safely so they cannot escape the public directory.

## Build 4 — Working REST API

- **What was asked:** Add an in-memory async repository, event and booking
  services, mock payment gateway, REST routes, curl examples and API-level
  tests. Reuse the existing state machine, search and sorting rules.
- **What came back:** A layered API was added around the existing HTTP server.
  The original search and sorting implementations were moved into `src/domain/`
  with compatibility exports retained at their old paths.
- **What was wrong / changed:** The Build 3 inventory used uppercase booking
  statuses while the state machine uses lowercase states. The API service now
  stores the state-machine values (`pending`, `paid`, `cancelled`) and delegates
  transitions to `assertTransition`. The mock gateway receives only an amount
  and a decline flag, never card details. No locks or transactions were added.

### Build 4 review notes

- The Build 2 copy in the supplied archive leaves the S04 acceptance criteria
  blank, while the Build 4 story still says publish and unpublish. The explicit
  Build 4 route list names publish but omits unpublish. I added
  `POST /api/events/:id/unpublish` so the API supports the full S04 story.
- The prompt does not prescribe how to request a mock decline. The API uses
  `{ "decline": true }`; a successful mock payment uses `{ "decline": false }`.
- `x-user-id` is required on write operations. Public event search remains
  available without a user header.

  ## Build 5: SQLite and the Overselling Fix
  ### 1. What was asked

- Implement SQLite persistence using Node.js built-in `node:sqlite`.
- Ensure data survives server restarts.
- Reproduce the ticket overselling problem.
- Fix overselling using an atomic SQL UPDATE.
- Create a demonstration with 50 people competing for one ticket.
- Ensure exactly one booking succeeds and 49 fail.
- Write an automated test proving the fix.
### 2. What was implemented

- Created `src/db/schema.sql` for the database tables.
- Created `src/db/connection.js` for SQLite connections.
- Created `src/repositories/sqlite.js` for persistent data storage.
- Added `reserveTickets()` to both SQLite and memory repositories.
- Updated `src/services/bookingService.js` to use atomic ticket reservations.
- Updated `src/server.js` to use the SQLite repository.
- Created `Scripts/seed.js` to insert sample data.
- Created `Scripts/oversell-demo.js` to demonstrate concurrent bookings.
- Created `src/test/oversell.test.js` to test the overselling fix.
- Added the `seed` command to `package.json`.
### 3. What came back (test results)

- Initial vulnerable demonstration: 50 bookings succeeded for a ticket with capacity 1.
- After implementing the atomic SQL update:
  - Total booking attempts: 50
  - Successful bookings: 1
  - Failed bookings: 49
  - Tickets sold: 1
  - Tickets remaining: 0
- Automated test suite: 72 passed, 0 failed.
- SQLite data remained available after stopping and restarting the server.
- The overselling test passed independently.
### 4. What was wrong or encountered

- The test file was initially run using the wrong path.
- Import paths needed correction because the test folder is inside `src`.
- The SQLite repository was updated to accept an injected database for isolated testing.
- The first overselling demonstration exposed the vulnerability: all 50 bookings succeeded despite a ticket capacity of 1.
- Git status could not be used because the project folder was not recognised as a Git repository.

### 5. Final outcome

The atomic SQL reservation successfully prevents overselling. Only one booking can reserve the last available ticket.

Build 5 core requirements were demonstrated successfully.

Final test result: 72 passed, 0 failed.


Build 6: Frontend Development

1. What was asked

- Build a frontend using plain HTML, CSS and JavaScript ES modules.
- Display and browse published events.
- Add search, city filtering, maximum-price filtering and sorting.
- Display event details and ticket tiers.
- Allow customers to select ticket quantities and create bookings.
- Add a checkout countdown and mock payment.
- Clearly identify sold-out tickets and prevent their selection.
- Display payment errors and allow customers to retry declined payments.
- Use mock data through the frontend API module without calling "fetch()".

2. What was implemented

Created the following frontend files:

- "public/index.html" — event browsing page and filters.
- "public/event.html" — event details and ticket booking page.
- "public/css/style.css" — frontend styling.
- "public/js/ui.js" — reusable DOM element creation and money-formatting functions.
- "public/js/mockData.js" — sample events, ticket tiers and bookings.
- "public/js/api.js" — mock API functions for listing events, retrieving events, creating bookings and processing payments.
- "public/js/pages/home.js" — homepage functionality, search, filtering and sorting.
- "public/js/pages/event.js" — event details, ticket selection, checkout, countdown and payment handling.

3. What was tested

- Event browsing and event details displayed correctly.
- Searching by event title and venue.
- Filtering events by city.
- Filtering events by maximum ticket price.
- Sorting events by date, price and availability.
- Displaying ticket prices consistently in Nigerian naira.
- Selecting available tickets and creating bookings.
- Rejecting quantities above 10.
- Preventing selection of sold-out tickets.
- Displaying the booking reference and total price.
- Running the 10-minute checkout countdown.
- Displaying declined payment errors.
- Successfully retrying a declined payment.
- Displaying successful payment confirmation.
- Handling invalid event IDs with an error message.
- Handling homepage loading errors.
- Checking that the CSS styling works on both pages.

4. What was wrong or encountered

- A temporary alert was added to check whether the Select ticket button responded. It was removed after confirming that the button worked.
- Selecting a ticket more than once could create duplicate checkout forms. This was corrected by removing the existing checkout section before creating another one.
- The stylesheet was named "style.css", while the initial HTML references used "styles.css". Both HTML pages were corrected to use the actual filename.
- Error handling was added to both pages to display helpful messages when event loading fails.

5. Lessons learned

- Reusable functions help avoid repeating code.
- Frontend forms should validate user input.
- Sold-out tickets must not be bookable.
- Payment failures should allow customers to retry.
- A checkout countdown helps communicate the seat-hold period.
- Browser testing is important for checking that individual features work together.
- AI-generated code should be reviewed and tested before being accepted.

6. Final outcome

The main Build 6 frontend features were implemented and manually tested in the browser.

The frontend uses mock data and does not yet connect directly to the backend API. Backend integration is reserved for Build 7.

AI Log – Build 7

What was asked

Build 7 required implementing authentication and authorization for the Event Ticketing application. This included:

- User signup and login.
- Secure password hashing.
- Signed authentication tokens using JWT.
- Three user roles: attendee, organizer and staff.
- Protected API routes and ownership checks.
- Connecting the frontend to the real API.
- Login, My Tickets and Organizer Dashboard functionality.

What came back

AI assistance was used to implement and connect:

- Password hashing and verification in "src/lib/password.js".
- Token signing and verification in "src/lib/token.js".
- Authentication logic in "src/services/authService.js".
- Authentication guards in "src/http/guards.js".
- Authentication routes in "src/routes/auth.js".
- User storage in the memory and SQLite repositories.
- Protected event and booking routes.
- Frontend session management in "public/js/session.js".
- API communication in "public/js/api.js".
- Login and organizer dashboard functionality.

What was wrong or encountered

- The server initially returned an internal error during login because "JWT_SECRET" was not set.
- The browser initially returned NOT_FOUND because the login URL contained an extra full stop.
- Some API route errors and code issues were corrected during implementation and testing.
- A booking ownership test confirmed that a different attendee receives "403 FORBIDDEN" when attempting to access another attendee's booking.

Changes and corrections made

- Added a secure JWT secret using Node's cryptographic random number generator.
- Saved the secret in the Windows user environment so it can be reused.
- Corrected the login URL and resolved the authentication configuration issue.
- Tested organizer login, event creation and publishing.
- Tested attendee login, event browsing, ticket booking and payment.
- Verified that paid tickets appear on the My Tickets page.
- Verified that attendees cannot access another attendee's booking.

What came back (test results)

- Automated test command: "npm test"
- Passed: 80
- Failed: 0
- Browser booking ownership test: 403 FORBIDDEN, as expected.
- Organizer and attendee browser workflows completed successfully.
- Server restarted successfully after saving the JWT secret.

Final outcome

Build 7 was completed successfully based on the automated tests and browser checks. Authentication, role-based access, event management, ticket booking, payment and booking ownership protection were verified.

Build 8 – AI Log

What I asked AI

- Help implementing refund calculations based on how close an event is.
- Help implementing booking cancellation and seat release.
- Help building a FIFO waitlist with timed offers.
- Help implementing automatic expiry of unpaid bookings and waitlist offers.
- Help testing frontend functionality and debugging errors.
- Help writing automated tests for expiry, refunds, and waitlist behaviour.

What AI returned

- A refund policy based on time remaining before an event.
- Guidance for implementing cancellation, refunds, and seat release.
- Waitlist service logic with FIFO ordering and 15-minute offers.
- Booking expiry protection using a controllable clock.
- Frontend countdown and cancellation preview improvements.
- Debugging explanations and automated test examples.

What was wrong or needed correction

- The "waitlistService" dependency was missing from the API route registration.
- A spelling mistake in the "cancelBooking" import prevented the Tickets page from loading.
- The countdown timer could reference its variable before initialization.
- The payment service did not initially reject expired pending bookings.
- Booking creation used "Date.now()" instead of the controllable test clock.

How I verified the work

- Tested refund boundaries and repeated cancellation.
- Tested FIFO waitlist ordering, offer acceptance, and expiry.
- Tested automatic booking expiry and seat release.
- Tested that expired bookings cannot be paid for.
- Tested the frontend cancellation preview and countdown.
- Ran the complete test suite: 115 passed, 0 failed.

What I learned

I learned how to implement refund policies, manage waitlists, use scheduled maintenance jobs, control time in automated tests, debug JavaScript errors, and verify application behaviour with unit and integration tests.

## Build 9 — AI mistake: Incorrect frontend API import

**What AI got wrong:**  
AI initially instructed me to import `apiRequest` directly into the check-in page. However, `apiRequest` was not exported from `public/js/api.js`.

**Why it was wrong:**  
The function was declared privately inside the API module, so another file could not import it.

**How we corrected it:**  
We added an exported `checkInTicket()` function inside `api.js`. It reuses the existing private `apiRequest()` helper to communicate with the check-in endpoint.

**Lesson learned:**  
Always inspect a module's exports before importing functions from it.