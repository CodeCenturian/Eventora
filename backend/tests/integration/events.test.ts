import jwt from "jsonwebtoken";
import { Pool } from "pg";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app";

const secret = "events-test-secret";
const id = "7ba676a7-cdfa-4a01-b9b2-c482b7285ca6";
const token = () => `Bearer ${jwt.sign({ sub: id }, secret)}`;

function client(role: "user" | "admin") {
    const pool = new Pool();
    const query = vi.spyOn(pool, "query").mockResolvedValue({ rows: [{ id, role }] });
    return { api: request(createApp(pool, secret)), query };
}

describe("event catalogue", () => {
    it("requires a valid bearer token for browsing", async () => {
        const { api, query } = client("user");
        expect((await api.get("/api/events")).status).toBe(401);
        expect((await api.get("/api/events/search").set("Authorization", "Bearer invalid")).status).toBe(401);
        expect(query).not.toHaveBeenCalled();
    });

    it("restricts event writes and seat changes to administrators", async () => {
        const { api } = client("user");
        const headers = { Authorization: token() };
        expect((await api.get("/api/events/manage").set(headers)).status).toBe(403);
        expect((await api.post("/api/events").set(headers)).status).toBe(403);
        expect((await api.put(`/api/events/${id}`).set(headers)).status).toBe(403);
        expect((await api.delete(`/api/events/${id}`).set(headers)).status).toBe(403);
        expect((await api.post(`/api/events/${id}/add-seats`).set(headers)).status).toBe(403);
    });

    it("rejects invalid date and price ranges and fractional seat additions", async () => {
        const { api } = client("admin");
        const headers = { Authorization: token() };
        expect((await api.get("/api/events/search?minPrice=50&maxPrice=30").set(headers)).status).toBe(400);
        expect((await api.get("/api/events/search?dateFrom=bad").set(headers)).status).toBe(400);
        expect((await api.post(`/api/events/${id}/add-seats`).set(headers).send({ seats: 1.5 })).status).toBe(400);
    });
});
