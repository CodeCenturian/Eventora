import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import type { Pool } from "pg";
import { z } from "zod";
import type { User } from "../auth/user";
import { HttpError } from "./errors";

export function authenticate(pool: Pool, secret: string): RequestHandler {
    return async (request, response, next) => {
        const token = /^Bearer (\S+)$/i.exec(request.get("authorization") ?? "")?.[1];
        if (!token) throw new HttpError(401, "Sign in to continue.");

        let id: string;
        try {
            const claims = jwt.verify(token, secret, { algorithms: ["HS256"] });
            id = z.uuid().parse(typeof claims === "object" ? claims.sub : undefined);
        } catch {
            throw new HttpError(401, "Invalid or expired session.");
        }

        const {
            rows: [user],
        } = await pool.query<User>("SELECT id, email, role FROM users WHERE id = $1", [id]);
        if (!user) throw new HttpError(401, "Invalid or expired session.");
        response.locals.user = user;
        next();
    };
}

export const requireAdmin: RequestHandler = (_request, response, next) => {
    if (response.locals.user.role !== "admin") throw new HttpError(403, "Administrator access is required.");
    next();
};
