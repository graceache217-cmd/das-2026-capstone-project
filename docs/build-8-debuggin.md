Build 8: Debugging Exercise Write-up

Introduction

During Build 8 of the Event Ticketing project, I encountered several bugs while implementing refunds, waitlists, booking expiry, and frontend functionality.

I used a step-by-step debugging approach: identify the error, inspect the relevant code, determine the root cause, apply a correction, and test the result.

Bug 1: Waitlist API returned HTTP 500

Problem:

Attendees could not join the waitlist. The API returned HTTP 500 instead of the expected HTTP 201.

Error message:

"TypeError: Cannot read properties of undefined (reading 'join')"

Root cause:

The "waitlistService" dependency was not passed to "registerApiRoutes()" in "src/http/app.js".

Solution:

Updated the function call to include the missing dependency:

registerApiRoutes(router, {
    eventService,
    bookingService,
    waitlistService
});

Verification:

The waitlist API tests passed. The complete test suite reached 114 passing tests with zero failures.

Bug 2: Tickets page failed to load

Problem:

The Tickets page remained stuck on "Loading your tickets..."

Error message:

"The requested module '../api.js' does not provide an export named 'cancalBooking'"

Root cause:

There was a spelling mistake in the import statement. The function was named "cancelBooking", but the page requested "cancalBooking".

Solution:

Corrected the spelling to:

cancelBooking

Verification:

The browser successfully loaded the Tickets page and displayed bookings and waitlist entries.

Bug 3: Countdown timer could cause a ReferenceError

Problem:

The countdown function could attempt to clear a timer before the timer variable had been initialized.

Root cause:

"updateCountdown()" was called before the "const timer" declaration. If an offer had already expired when the page loaded, accessing the timer could cause a JavaScript ReferenceError.

Solution:

Declared the timer variable before the function:

let timer;

Then assigned the interval after the initial countdown update:

updateCountdown();
timer = setInterval(updateCountdown, 1000);

Verification:

The countdown displayed correctly, decreased every second, and disabled the Accept offer button when the offer expired.

Bug 4: Expired bookings could reach the payment gateway

Problem:

The payment service did not explicitly reject an expired pending booking with the required "BOOKING_EXPIRED" error.

Root cause:

The payment function checked the booking status but did not check whether its expiry time had passed.

Solution:

Added an expiry check before calling the payment gateway:

if (
    booking.status === "pending" &&
    booking.expiresAt &&
    new Date(booking.expiresAt).getTime() <= now().getTime()
) {
    throw new DomainError(
        "This booking has expired. You cannot pay for it.",
        "BOOKING_EXPIRED"
    );
}

Verification:

Added a test that advances the clock beyond the 10-minute booking hold period. The test confirms that payment is rejected with "BOOKING_EXPIRED" and the payment gateway is never called.

Bug 5: Booking creation used the real system clock

Problem:

Booking expiry was calculated using "Date.now()", making it difficult to control expiry during automated tests.

Root cause:

The booking creation logic used the real system clock instead of the project's controllable clock.

Solution:

Changed booking creation to use the shared "now()" function:

createdAt: now().toISOString(),
expiresAt: new Date(
    now().getTime() + 10 * 60 * 1000
).toISOString()

Verification:

Used "setClock()" and "resetClock()" in automated tests to simulate time passing without waiting in real time.

Debugging approach and lessons learned

The debugging process taught me to:

1. Read error messages carefully instead of guessing.
2. Trace errors to the actual file and line where they occur.
3. Check how services and dependencies are connected.
4. Use automated tests to reproduce and verify bugs.
5. Use a controllable clock when testing time-dependent features.
6. Test both successful operations and failure conditions.
7. Run the complete test suite after making changes.

Final verification

After correcting the bugs and adding the expired-payment test, I ran the complete project test suite.

Final result: 115 tests passed, 0 tests failed.

The browser tests also confirmed that the homepage, Tickets page, cancellation preview, seat release, waitlist offers, and countdown functionality worked correctly.

Conclusion

This debugging exercise improved my ability to identify root causes, trace errors across different layers of an application, and verify corrections through automated tests.

I also learned that a successful feature implementation requires testing not only the expected outcome but also boundary conditions and failure scenarios.