import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promises as fs } from "node:fs";
import { Router } from "./router.js";
import { createMemoryRepository } from "../repositories/memory.js";
import { createEventService } from "../services/eventService.js";
import { createBookingService } from "../services/bookingService.js";
import { createMockPaymentGateway } from "../lib/mockPaymentGateway.js";
import { createWaitlistService } from "../services/waitlistService.js";
import { createCheckInService } from "../services/checkInService.js";
import { createSeatService } from "../services/seatService.js";
import { registerApiRoutes } from "../routes/apiRoutes.js";
import { DomainError } from "../errors.js";
import { createAuthService } from "../services/authService.js";
import { registerAuthRoutes } from "../routes/auth.js";
import {createMaintenanceJob} from "../jobs/maintenance.js";
import { createIpRateLimiter } from "../lib/rateLimiter.js";


const DEFAULT_PUBLIC_DIR = fileURLToPath(
    new URL("../../public/", import.meta.url)
);

const CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8"
};

function sendJson(response, statusCode, payload) {
    response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
});
    response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
    if (!request.headers["content-type"]?.includes("application/json")) {
        return undefined;
    }

    let raw = "";
    for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 1_000_000) {
            const error = new Error("Request body is too large.");
            error.statusCode = 413;
            error.code = "PAYLOAD_TOO_LARGE";
            throw error;
        }
    }

    if (raw.trim() === "") return undefined;

    try {
        return JSON.parse(raw);
    } catch {
        const error = new Error("Request body contains invalid JSON.");
        error.statusCode = 400;
        error.code = "BAD_JSON";
        throw error;
    }
}

async function serveStatic(response, pathname, publicDir) {
    let requestedPath;

    try {
        requestedPath = decodeURIComponent(pathname);
    } catch {
        sendJson(response, 400, {
            error: { code: "BAD_PATH", message: "The requested path is invalid." }
        });
        return;
    }

    const relativePath = requestedPath === "/" ?
        "index.html" : requestedPath.replace(/^\/+/, "");
    const candidate = path.resolve(publicDir, relativePath);
    const rootPrefix = publicDir.endsWith(path.sep) ? publicDir : publicDir + path.sep;

    if (candidate !== publicDir && !candidate.startsWith(rootPrefix)) {
        sendJson(response, 403, {
            error: { code: "FORBIDDEN", message: "The requested path is not allowed." }
        });
        return;
    }

    try {
        const realRoot = await fs.realpath(publicDir);
        const realFile = await fs.realpath(candidate);
        if (realFile !== realRoot && !realFile.startsWith(realRoot + path.sep)) {
            sendJson(response, 403, {
                error: { code: "FORBIDDEN", message: "The requested path is not allowed." }
            });
            return;
        }

        const fileInfo = await fs.stat(realFile);
        if (!fileInfo.isFile()) throw new Error("Not a file.");

        const contents = await fs.readFile(realFile);
        response.writeHead(200, {
    "Content-Type": CONTENT_TYPES[path.extname(realFile).toLowerCase()] ??
        "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
});
        response.end(contents);
    } catch {
        sendJson(response, 404, {
            error: { code: "NOT_FOUND", message: "The requested resource was not found." }
        });
    }
}

function statusForError(error) {
    if (error.statusCode) return error.statusCode;
    if (!(error instanceof DomainError)) return 500;
    const statuses = {
        VALIDATION: 400,
        BAD_JSON: 400,
        PAYLOAD_TOO_LARGE: 413,
        UNAUTHENTICATED: 401,
        INVALID_CREDENTIALS: 401,
        EMAIL_TAKEN: 409,
        FORBIDDEN: 403,
        NOT_FOUND: 404,
        SOLD_OUT: 409,
        INVALID_STATE: 409,
        INVALID_TRANSITION: 409,
        PAYMENT_DECLINED: 409,
        DUPLICATE_TIER: 409,
        REFERENCE_COLLISION: 409,
        INVALID: 400,
        ALREADY_CHECKED_IN: 409,
        RATE_LIMITED: 429
    };
    return statuses[error.code] ?? 400;
}

export function createApp({
    publicDir = DEFAULT_PUBLIC_DIR,
    repository = createMemoryRepository(),
    paymentGateway = createMockPaymentGateway(),
    ticketSecret = process.env.TICKET_SECRET
} = {}) {
    const router = new Router();
    const eventService = createEventService(repository);
    const bookingService = createBookingService(repository, paymentGateway, { ticketSecret });
    const waitlistService = createWaitlistService(repository, bookingService);
    const checkInService = createCheckInService(repository, {ticketSecret});
    const seatService = createSeatService(repository, waitlistService);

bookingService.setSeatService(seatService);

const maintenanceJob = createMaintenanceJob(
    repository,
    seatService,
    waitlistService
);

const authService = createAuthService(repository);
const loginRateLimit = createIpRateLimiter({
    limit: 5,
    windowMs: 15 * 60 * 1000
});

const checkInRateLimit = createIpRateLimiter({
    limit: 10,
    windowMs: 60 * 1000
});   
    

    router.get("/health", () => ({ status: "ok" }));
    registerApiRoutes(router, {
    eventService,
    bookingService,
    waitlistService,
    checkInService,
    checkInRateLimit
});

registerAuthRoutes(router, {
    authService,
    loginRateLimit
});

    const server = http.createServer(async (request, response) => {
        try {
            const url = new URL(request.url, "http://localhost");
            request.body = await readJsonBody(request);

            const route = router.match(request.method, url.pathname);
            if (route) {
                const result = await route.handler({
                    request,
                    params: route.params,
                    url
                });
                if (result && Number.isInteger(result.statusCode) && "body" in result) {
                    sendJson(response, result.statusCode, result.body);
                } else {
                    sendJson(response, 200, result ?? {});
                }
                return;
            }

            if (url.pathname.startsWith("/api/") || url.pathname === "/api") {
                sendJson(response, 404, {
                    error: { code: "NOT_FOUND", message: "API route not found." }
                });
                return;
            }

            if (request.method !== "GET" && request.method !== "HEAD") {
                sendJson(response, 404, {
                    error: { code: "NOT_FOUND", message: "Route not found." }
                });
                return;
            }

            await serveStatic(response, url.pathname, path.resolve(publicDir));
        } catch (error) {     
            console.error("SERVER ERROR:", error);       
            const statusCode = statusForError(error);
            const code = error.code ?? "INTERNAL_ERROR";
            const message = statusCode >= 500 ?
                "An unexpected server error occurred." : error.message;

            sendJson(response, statusCode, {
                error: { code, message }
            });
        }
    });
    
    const maintenanceTimer = setInterval(() => {
        maintenanceJob.run().catch(error => {
            console.error("MAINTENANCE ERROR:", error);
        });
    }, 60 * 1000);

    maintenanceTimer.unref();

    return server;

}
