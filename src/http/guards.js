import { DomainError } from "../errors.js";
import { verifyToken } from "../lib/token.js";

export function requireUser(request) {
    const authorization = request.headers.authorization;

    if (
        typeof authorization !== "string" ||
        !authorization.startsWith("Bearer ")
    ) {
        throw new DomainError(
            "You must log in to access this resource.",
            "UNAUTHENTICATED"
        );
    }

    const token = authorization.slice(7).trim();

    if (!token) {
        throw new DomainError(
            "You must log in to access this resource.",
            "UNAUTHENTICATED"
        );
    }

    const payload = verifyToken(token);

    if (
        typeof payload.sub !== "string" ||
        !payload.sub ||
        !["attendee", "organizer", "staff"].includes(payload.role)
    ) {
        throw new DomainError(
            "Your authentication token is invalid.",
            "UNAUTHENTICATED"
        );
    }

    return {
        id: payload.sub,
        role: payload.role
    };
}

export function requireRole(...allowedRoles) {
    return function (request) {
        const user = requireUser(request);

        if (!allowedRoles.includes(user.role)) {
            throw new DomainError(
                "You do not have permission to perform this action.",
                "FORBIDDEN"
            );
        }

        return user;
    };
}