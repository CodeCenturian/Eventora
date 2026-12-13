import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../../src/app";

describe("authentication request validation", () => {
    it("rejects invalid registration before accessing the database", async () => {
        const response = await request(app).post("/api/auth/register").send({
            email: "not-an-email", password: "short",
        });
        expect(response.status).toBe(400);
        expect(response.body.error).toMatch(/email/i);
    });

    it("requires credentials for login", async () => {
        const response = await request(app).post("/api/auth/login").send({});
        expect(response.status).toBe(400);
        expect(response.body.error).toMatch(/email/i);
    });
});
