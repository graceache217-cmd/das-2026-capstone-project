import { DomainError } from "../errors.js";
import { newId } from "../ids.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { signToken } from "../lib/token.js";

const ALLOWED_ROLES = ["attendee", "organizer", "staff"];

function publicUser(user) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt
    };
}

function normalizeEmail(email) {
    if (typeof email !== "string") {
        throw new DomainError("A valid email address is required.");
    }

    const normalized = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        throw new DomainError("A valid email address is required.");
    }

    return normalized;
}

export function createAuthService(repository) {
    return {
        async signup(input = {}) {
            const email = normalizeEmail(input.email);

            if (
                typeof input.password !== "string" ||
                input.password.length < 8
            ) {
                throw new DomainError(
                    "Password must contain at least 8 characters."
                );
            }

            if (input.role && input.role !== "attendee") {
          throw new DomainError(
         "Public registration is only available for attendees.",
         "FORBIDDEN"
         );
         }

            const role = "attendee";
            const existingUser = await repository.getUserByEmail(email);

            if (existingUser) {
                throw new DomainError(
                    "An account with this email already exists.",
                    "EMAIL_TAKEN"
                );
            }

            const passwordHash = await hashPassword(input.password);

            const user = {
                id: newId(),
                name: typeof input.name === "string" &&
                    input.name.trim()
                    ? input.name.trim()
                    : email.split("@")[0],
                email,
                passwordHash,
                role
            };

            try {
                await repository.saveUser(user);
            } catch (error) {
                if (String(error.code).includes("CONSTRAINT")) {
                    throw new DomainError(
                        "An account with this email already exists.",
                        "EMAIL_TAKEN"
                    );
                }

                throw error;
            }

            return {
                user: publicUser(user),
                token: signToken({
                    sub: user.id,
                    role: user.role
                })
            };
        },

        async login(input = {}) {
            const email = normalizeEmail(input.email);
            const password = input.password;

            const user = await repository.getUserByEmail(email);

            const validPassword = user
                ? await verifyPassword(password, user.passwordHash)
                : false;

            if (!validPassword) {
                throw new DomainError(
                    "Email or password is incorrect.",
                    "INVALID_CREDENTIALS"
                );
            }

            return {
                user: publicUser(user),
                token: signToken({
                    sub: user.id,
                    role: user.role
                })
            };
        },

        async getMe(userId) {
            const user = await repository.getUser(userId);

            if (!user) {
                throw new DomainError(
                    "User account was not found.",
                    "UNAUTHENTICATED"
                );
            }

            return publicUser(user);
        }
    };
}