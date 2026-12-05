import { now } from "../lib/clock.js";

export function createMaintenanceJob(
    repository,
    seatService,
    waitlistService
) {
    return {
        async run() {
            const currentTime = now();
            const bookings = await repository.listBookings();
            const expiredBookings = [];

            for (const booking of bookings) {
                if (booking.status !== "pending") {
                    continue;
                }

                if (!booking.expiresAt) {
                    continue;
                }

                const expiryTime = new Date(booking.expiresAt);

                if (
                    !Number.isFinite(expiryTime.getTime()) ||
                    expiryTime > currentTime
                ) {
                    continue;
                }

                const cancelledAt = currentTime.toISOString();

                const updated = await repository.updateBookingIfStatus(
                    booking.reference,
                    "pending",
                    {
                        status: "cancelled",
                        cancelledAt,
                        refundedAt: null,
                        refundAmountCents: 0
                    }
                );

                // Another operation may already have changed this booking.
                if (!updated) {
                    continue;
                }

                await seatService.releaseSeats(
                    booking.tierId,
                    booking.quantity
                );

                expiredBookings.push(booking.reference);
            }

            const expiredOffers = await waitlistService.expireOffers();

            return {
                expiredBookings,
                expiredOffers
            };
        }
    };
}