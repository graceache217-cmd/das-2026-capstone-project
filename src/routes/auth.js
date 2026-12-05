import { requireUser } from "../http/guards.js";

export function registerAuthRoutes(router, { authService }) {
    router.post("/api/auth/signup", async ({ request }) => {
        const result = await authService.signup(request.body ?? {});

        return {
            statusCode: 201,
            body: result
        };
    });

    router.post("/api/auth/login", async ({ request }) => {
        const result = await authService.login(request.body ?? {});

        return {
            statusCode: 200,
            body: result
        };
    });

    router.get("/api/auth/me", async ({ request }) => {
        const user = requireUser(request);

        return {
            statusCode: 200,
            body: {
                user: await authService.getMe(user.id)
            }
        };
    });
}