export async function api(path, { token, method = "GET", body, signal } = {}) {
    const response = await fetch(`/api${path}`, {
        method,
        signal,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
        const error = new Error(result?.error || "The server could not complete your request.");
        error.status = response.status;
        throw error;
    }
    return result;
}

export const categories = {
    concert: "Concert",
    conference: "Conference",
    sports: "Sports",
    theatre: "Theatre",
};
export const money = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
});
export const eventDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
export const upcoming = startsAt => new Date(startsAt).getTime() > Date.now();

export function localDateTime(value) {
    const date = new Date(value);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
}
