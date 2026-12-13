import express from "express";
import cors from "cors";
import type { Pool } from "pg";
import { authenticate, authRoutes } from "./auth";
import { eventRoutes } from "./events";
import { bookingRoutes } from "./bookings";
import { handleError } from "./http";

export function createApp(pool: Pool, secret: string) {
    const app = express();
    app.use(cors());
    app.use(express.json());
    const auth = authenticate(pool, secret);
    app.use("/api/auth", authRoutes(pool, secret));
    app.use("/api/events", eventRoutes(pool, auth));
    app.use("/api/bookings", bookingRoutes(pool, auth));
    app.use(handleError);
    return app;
}

