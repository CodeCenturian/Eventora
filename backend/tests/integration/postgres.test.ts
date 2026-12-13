import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import "../../src/config/env";
import { migrate } from "../../src/db/migrate";

const connectionString = process.env.TEST_DATABASE_URL;
const databaseTimeout = 45_000;

describe.skipIf(!connectionString)("Postgres API integration", () => {
    const schema = `eventora_test_${randomUUID().replaceAll("-", "")}`;
    const root = new Pool({ connectionString, connectionTimeoutMillis: 8_000 });
    const pool = new Pool({ connectionString, options: `-c search_path=${schema}`, connectionTimeoutMillis: 8_000 });
    const api = request(createApp(pool, "postgres-integration-test"));
    const password = "fixture-only-password";
    const startsAt = new Date(Date.now() + 7 * 86400000).toISOString();
    let admin: string;
    let fan: string;
    let other: string;

    async function register(email: string) {
        const response = await api.post("/api/auth/register").send({ email, password, role: "admin" });
        expect(response.status).toBe(201);
        expect(response.body.user.role).toBe("user");
        return `Bearer ${response.body.token}`;
    }

    beforeAll(async () => {
        await root.query(`CREATE SCHEMA ${schema}`);
        await migrate(pool);
        await migrate(pool);
        admin = await register("admin@example.com");
        await pool.query("UPDATE users SET role = 'admin' WHERE email = $1", ["admin@example.com"]);
        fan = await register("fan@example.com");
        other = await register("other@example.com");
    }, databaseTimeout);

    afterAll(async () => {
        await pool.end();
        try { await root.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); }
        finally { await root.end(); }
    }, databaseTimeout);

    async function create(eventCode: string, fields = {}) {
        const response = await api.post("/api/events").set("Authorization", admin).send({
            eventCode, name: "Night at the Studio", venue: "Station Hall", category: "concert",
            startsAt, ticketPrice: 125.45, seatsAvailable: 3, ...fields,
        });
        expect(response.status, response.text).toBe(201);
        return response.body;
    }

    it("persists hashed passwords and logs in through a fresh pool", async () => {
        const reopened = new Pool({ connectionString, options: `-c search_path=${schema}` });
        try {
            const { rows: [record] } = await reopened.query("SELECT password_hash FROM users WHERE email = $1", ["fan@example.com"]);
            expect(record.password_hash).toMatch(/^\$2[aby]\$/);
            const login = request(createApp(reopened, "postgres-integration-test"));
            expect((await login.post("/api/auth/login").send({ email: " FAN@example.com ", password })).body.user.email).toBe("fan@example.com");
            expect((await login.post("/api/auth/login").send({ email: "fan@example.com", password: "wrong" })).status).toBe(401);
            expect((await api.post("/api/auth/register").send({ email: "FAN@example.com", password })).status).toBe(409);
        } finally { await reopened.end(); }
    }, databaseTimeout);

    it("enforces a single event code, filters by all fields, and hides deleted or past events", async () => {
        const live = await create("FIRST");
        const past = await create("PAST", { startsAt: "2000-01-01T00:00:00Z" });
        const second = await create("SECOND", { name: "Another", ticketPrice: 400 });
        const duplicate = await api.post("/api/events").set("Authorization", admin).send({ ...live, eventCode: "first" });
        expect(duplicate.status).toBe(409);
        expect(duplicate.body.error).toMatch(/event code/i);
        const update = await api.put(`/api/events/${second.id}`).set("Authorization", admin).send({ eventCode: "FIRST" });
        expect(update.status).toBe(409);
        const results = await api.get("/api/events/search").set("Authorization", fan).query({
            name: "STUDIO", venue: "station", category: "concert", minPrice: "125.45", maxPrice: "125.45",
            dateFrom: new Date(Date.parse(startsAt) - 1000).toISOString(), dateTo: startsAt,
        });
        expect(results.status, results.text).toBe(200);
        expect(results.body.map(event => event.eventCode)).toEqual(["FIRST"]);
        expect((await api.post(`/api/events/${live.id}/add-seats`).set("Authorization", admin).send({ seats: 2 })).body.seatsAvailable).toBe(5);
        expect((await api.delete(`/api/events/${live.id}`).set("Authorization", admin)).status).toBe(204);
        expect((await api.get("/api/events").set("Authorization", fan)).body.map(event => event.id)).toEqual([second.id]);
        expect((await api.get("/api/events/manage").set("Authorization", admin)).body.map(event => event.id)).toContain(past.id);
    }, databaseTimeout);

    it("prevents overbooking and restores seats exactly once on concurrent cancellation", async () => {
        const event = await create("RACE", { seatsAvailable: 2 });
        const book = () => api.post(`/api/events/${event.id}/book`).set("Authorization", fan).send({ tickets: 2 });
        const attempts = await Promise.all([book(), book()]);
        expect(attempts.map(result => result.status).sort(), attempts.map(result => result.text).join("\n")).toEqual([201, 409]);
        const booking = attempts.find(result => result.status === 201)!.body;
        expect(booking).toMatchObject({ eventId: event.id, tickets: 2, totalPrice: 250.9, status: "confirmed" });
        expect(booking.bookedAt).toEqual(expect.any(String));
        const priceChange = await api.put(`/api/events/${event.id}`).set("Authorization", admin).send({ ticketPrice: 200 });
        expect(priceChange.body.seatsAvailable).toBe(0);
        const history = await api.get("/api/bookings/me").set("Authorization", fan);
        expect(history.body).toEqual([expect.objectContaining({ id: booking.id, totalPrice: 250.9 })]);
        expect((await api.get("/api/bookings/me").set("Authorization", other)).body).toEqual([]);
        const cancel = (token: string) => api.post(`/api/bookings/${booking.id}/cancel`).set("Authorization", token);
        expect((await cancel(other)).status).toBe(404);
        const cancellations = await Promise.all([cancel(fan), cancel(fan)]);
        expect(cancellations.map(result => result.status).sort()).toEqual([200, 409]);
        const { rows: [row] } = await pool.query("SELECT seats_available FROM events WHERE id = $1", [event.id]);
        expect(Number(row.seats_available)).toBe(2);
        expect((await api.get("/api/bookings/me").set("Authorization", fan)).body[0].status).toBe("cancelled");
    }, databaseTimeout);

    it("blocks booking and cancellation after an event's start without changing inventory", async () => {
        const event = await create("STARTED");
        const path = `/api/events/${event.id}/book`;
        const first = await api.post(path).set("Authorization", fan).send({ tickets: 1 });
        expect(first.status, first.text).toBe(201);
        expect((await api.put(`/api/events/${event.id}`).set("Authorization", admin).send({ startsAt: "2000-01-01T00:00:00Z" })).status).toBe(200);
        expect((await api.post(path).set("Authorization", fan).send({ tickets: 1 })).status).toBe(409);
        expect((await api.post(`/api/bookings/${first.body.id}/cancel`).set("Authorization", fan)).status).toBe(409);
        const { rows: [row] } = await pool.query("SELECT seats_available FROM events WHERE id = $1", [event.id]);
        expect(Number(row.seats_available)).toBe(2);
    }, databaseTimeout);
});
