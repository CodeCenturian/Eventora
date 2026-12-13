import jwt from "jsonwebtoken";
import { Pool } from "pg";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app";

const secret = "bookings-test-secret";
const id = "7ba676a7-cdfa-4a01-b9b2-c482b7285ca6";
const headers = { Authorization: `Bearer ${jwt.sign({ sub: id }, secret)}` };

describe("ticket booking requests", () => {
    it("requires sign-in to view or cancel bookings", async () => {
        const api = request(createApp(new Pool(), secret));
        expect((await api.get("/api/bookings/me")).status).toBe(401);
        expect((await api.post(`/api/bookings/${id}/cancel`)).status).toBe(401);
    });

    it.each([0, -1, 1.5, "2", null])("rejects invalid ticket count %s before opening a transaction", async tickets => {
        const pool = new Pool();
        vi.spyOn(pool, "query").mockResolvedValue({ rows: [{ id, role: "user" }] });
        const connect = vi.spyOn(pool, "connect");
        const response = await request(createApp(pool, secret))
            .post(`/api/events/${id}/book`).set(headers).send({ tickets });
        expect(response.status).toBe(400);
        expect(response.body.error).toMatch(/tickets/i);
        expect(connect).not.toHaveBeenCalled();
    });
});
