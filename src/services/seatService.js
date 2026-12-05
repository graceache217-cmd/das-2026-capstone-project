import { DomainError } from "../errors.js";

export function createSeatService(repository, waitlistService) {
    return {
        async releaseSeats(tierId, quantity) {
            if (
                typeof tierId !== "string" ||
                !Number.isSafeInteger(quantity) ||
                quantity < 1
            ) {
                throw new DomainError(
                    "A valid tier and quantity are required.",
                    "VALIDATION"
                );
            }

            const released = await repository.releaseTickets(
                tierId,
                quantity
            );

            if (!released) {
                throw new DomainError(
                    "Could not release the requested seats.",
                    "INVENTORY_ERROR"
                );
            }

            await waitlistService.offerAvailableSeats(tierId);

            return repository.getTier(tierId);
        }
    };
}