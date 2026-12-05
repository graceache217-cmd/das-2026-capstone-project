import { DomainError } from "../errors.js";

export function createIpRateLimiter({ limit, windowMs }) {
    const attempts = new Map();

    return function checkLimit(request) {
        const ip = request.socket?.remoteAddress ?? "unknown";
        const currentTime = Date.now();

        let record = attempts.get(ip);

        if (!record || currentTime >= record.resetAt) {
            record = {
                count: 0,
                resetAt: currentTime + windowMs
            };
        }

        record.count += 1;
        attempts.set(ip, record);

        if (record.count > limit) {
            throw new DomainError(
                "Too many requests. Please try again later.",
                "RATE_LIMITED"
            );
        }
    };
}
