import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../http/app.js";

async function withServer(run) {
    const server = createApp();
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
        await run(baseUrl);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
}

test("GET /health returns the required JSON response over HTTP", async () => {
    await withServer(async (baseUrl) => {
        const response = await fetch(`${baseUrl}/health`);
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { status: "ok" });
    });
});

test("unknown API paths return a JSON 404", async () => {
    await withServer(async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/missing`);
        assert.equal(response.status, 404);
        assert.deepEqual(await response.json(), {
            error: { code: "NOT_FOUND", message: "API route not found." }
        });
    });
});

test("malformed JSON returns a JSON 400 without a stack trace", async () => {
    await withServer(async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/example`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{not-json"
        });
        const body = await response.json();

        assert.equal(response.status, 400);
        assert.equal(body.error.code, "BAD_JSON");
        assert.equal(typeof body.error.message, "string");
        assert.equal("stack" in body, false);
    });
});

test("serves files from the public directory", async () => {
    await withServer(async (baseUrl) => {
        const response = await fetch(`${baseUrl}/`);
        assert.equal(response.status, 200);
        assert.match(await response.text(), /Event Ticketing/);
    });
});

test("does not serve files outside the public directory", async () => {
    await withServer(async (baseUrl) => {
        const response = await fetch(`${baseUrl}/%2e%2e%2fpackage.json`);
        assert.equal(response.status, 403);
        assert.deepEqual(await response.json(), {
            error: {
                code: "FORBIDDEN",
                message: "The requested path is not allowed."
            }
        });
    });
});
