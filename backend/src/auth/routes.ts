import bcrypt from "bcrypt";
import { Router } from "express";
import jwt from "jsonwebtoken";
import type { Pool } from "pg";
import { z } from "zod";
import { hasPgCode } from "../db/postgres";
import { HttpError } from "../middleware/errors";
import type { User } from "./user";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z
    .string()
    .min(1)
    .refine(value => Buffer.byteLength(value) <= 72, "Must fit in 72 bytes.");
const login = z.object({ email, password });
const registration = login.extend({
    password: password.refine(value => value.length >= 8, "Use at least 8 characters."),
});

export function authRoutes(pool: Pool, secret: string) {
    const router = Router();
    const session = (user: User) => ({
        user,
        token: jwt.sign({ sub: user.id }, secret, { algorithm: "HS256", expiresIn: "8h" }),
    });

    router.post("/register", async (request, response) => {
        const input = registration.parse(request.body ?? {});
        const hash = await bcrypt.hash(input.password, 12);
        try {
            const {
                rows: [user],
            } = await pool.query<User>(
                "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, role",
                [input.email, hash],
            );
            response.status(201).json(session(user));
        } catch (error) {
            if (hasPgCode(error, "23505")) throw new HttpError(409, "An account already uses this email.");
            throw error;
        }
    });

    router.post("/login", async (request, response) => {
        const input = login.parse(request.body ?? {});
        const {
            rows: [record],
        } = await pool.query<User & { password_hash: string }>(
            "SELECT id, email, role, password_hash FROM users WHERE email = $1",
            [input.email],
        );
        if (!record || !(await bcrypt.compare(input.password, record.password_hash))) {
            throw new HttpError(401, "Incorrect email or password.");
        }
        const { id, email, role } = record;
        response.json(session({ id, email, role }));
    });
    return router;
}
