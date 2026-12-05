const TOKEN_KEY = "event_ticketing_token";
const USER_KEY = "event_ticketing_user";

export function saveSession({ token, user }) {
    if (!token || !user) {
        throw new Error("A token and user are required.");
    }

    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getToken() {
    return sessionStorage.getItem(TOKEN_KEY);
}

export function getUser() {
    const storedUser = sessionStorage.getItem(USER_KEY);

    if (!storedUser) {
        return null;
    }

    try {
        return JSON.parse(storedUser);
    } catch {
        clearSession();
        return null;
    }
}

export function clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
}

export function isLoggedIn() {
    return Boolean(getToken());
}