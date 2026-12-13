import express from "express";
import cors from "cors";
import type { Pool } from "pg";
import { authRoutes } from "./auth";
import { handleError } from "./http";

export function createApp(pool: Pool, secret: string) {
    const app = express();
    app.use(cors());
    app.use(express.json());
    app.use("/api/auth", authRoutes(pool, secret));
    app.use(handleError);
    return app;
}

