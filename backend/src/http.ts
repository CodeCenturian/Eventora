import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

export function hasPgCode(error: unknown, code: string) {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

export const handleError: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof ZodError) {
        const issue = error.issues[0];
        const label = issue.path.join(".") || "request";
        response.status(400).json({ error: `${label}: ${issue.message}` });
        return;
    }
    if (error instanceof HttpError) {
        response.status(error.status).json({ error: error.message });
        return;
    }
    if (error.status === 400 && error.type === "entity.parse.failed") {
        response.status(400).json({ error: "Invalid JSON request body." });
        return;
    }
    if (error.status === 413) {
        response.status(413).json({ error: "Request body is too large." });
        return;
    }
    console.error("Unexpected API error", error);
    response.status(500).json({ error: "An unexpected error occurred." });
};
