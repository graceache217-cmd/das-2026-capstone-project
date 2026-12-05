// A small method-and-path router. Route handlers receive { request, params }.
export class Router {
    #routes = [];

    add(method, path, handler) {
        if (typeof method !== "string" || typeof path !== "string" ||
            typeof handler !== "function") {
            throw new TypeError("A route needs a method, path and handler.");
        }

        const parts = path.split("/").filter(Boolean);
        this.#routes.push({
            method: method.toUpperCase(),
            path,
            parts,
            handler
        });

        return this;
    }

    get(path, handler) {
        return this.add("GET", path, handler);
    }

    post(path, handler) {
        return this.add("POST", path, handler);
    }

    match(method, pathname) {
        const requestParts = pathname.split("/").filter(Boolean);

        for (const route of this.#routes) {
            if (route.method !== method.toUpperCase() ||
                route.parts.length !== requestParts.length) {
                continue;
            }

            const params = {};
            let matched = true;

            for (let index = 0; index < route.parts.length; index++) {
                const expected = route.parts[index];
                const actual = requestParts[index];

                if (expected.startsWith(":")) {
                    try {
                        params[expected.slice(1)] = decodeURIComponent(actual);
                    } catch {
                        matched = false;
                        break;
                    }
                } else if (expected !== actual) {
                    matched = false;
                    break;
                }
            }

            if (matched) {
                return { handler: route.handler, params };
            }
        }

        return null;
    }
}
