let currentTime = () => new Date();

export function now() {
    return new Date(currentTime().getTime());
}

export function setClock(date) {
    const time = new Date(date);

    if (!Number.isFinite(time.getTime())) {
        throw new TypeError("Invalid clock date.");
    }

    currentTime = () => new Date(time.getTime());
}

export function resetClock() {
    currentTime = () => new Date();
}