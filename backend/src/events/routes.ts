import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { z } from "zod";
import { bookTickets } from "../bookings/routes";
import { hasPgCode } from "../db/postgres";
import { requireAdmin } from "../middleware/auth";
import { HttpError } from "../middleware/errors";

const category = z.enum(["concert", "conference", "sports", "theatre"]);
const date = z.iso.datetime({ offset: true });
const seats = z.number().int().min(0).max(1_000_000);
const text = z.string().trim().min(1).max(120);
const price = z
    .number()
    .min(0)
    .max(1_000_000)
    .refine(
        value => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001,
        "Use at most two decimal places.",
    );
const event = z.object({
    eventCode: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9][A-Z0-9-]{0,31}$/),
    name: text,
    venue: text,
    category,
    startsAt: date,
    ticketPrice: price,
    seatsAvailable: seats,
});
const changes = event
    .partial()
    .refine(value => Object.keys(value).length > 0, "Provide event details to update.");
const queryPrice = z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .transform(Number)
    .pipe(price)
    .optional();
const filters = z
    .object({
        name: text.optional(),
        venue: text.optional(),
        category: category.optional(),
        dateFrom: date.optional(),
        dateTo: date.optional(),
        minPrice: queryPrice,
        maxPrice: queryPrice,
    })
    .refine(
        value => !value.dateFrom || !value.dateTo || Date.parse(value.dateFrom) <= Date.parse(value.dateTo),
        { path: ["dateTo"], message: "Must be on or after the start of the range." },
    )
    .refine(
        value =>
            value.minPrice === undefined || value.maxPrice === undefined || value.minPrice <= value.maxPrice,
        { path: ["maxPrice"], message: "Must be at least the minimum price." },
    );

const columns = `id, event_code AS "eventCode", name, venue, category, starts_at AS "startsAt",
    price_cents::float8 / 100 AS "ticketPrice", seats_available::float8 AS "seatsAvailable"`;
const active = "deleted_at IS NULL";

function cents(value: number | undefined) {
    return value === undefined ? undefined : Math.round(value * 100);
}

export function eventRoutes(pool: Pool, auth: RequestHandler) {
    const router = Router();
    router.use(auth);

    const list: RequestHandler = async (request, response) => {
        const input = filters.parse(request.path === "/search" ? request.query : {});
        const { rows } = await pool.query(
            `SELECT ${columns} FROM events
             WHERE ${active} AND starts_at > CURRENT_TIMESTAMP
             AND ($1::text IS NULL OR strpos(lower(name), lower($1)) > 0)
             AND ($2::text IS NULL OR strpos(lower(venue), lower($2)) > 0)
             AND ($3::text IS NULL OR category = $3)
             AND ($4::timestamptz IS NULL OR starts_at >= $4)
             AND ($5::timestamptz IS NULL OR starts_at <= $5)
             AND ($6::integer IS NULL OR price_cents >= $6)
             AND ($7::integer IS NULL OR price_cents <= $7)
             ORDER BY starts_at, id`,
            [
                input.name,
                input.venue,
                input.category,
                input.dateFrom,
                input.dateTo,
                cents(input.minPrice),
                cents(input.maxPrice),
            ],
        );
        response.json(rows);
    };
    router.get("/", list);
    router.get("/search", list);
    router.get("/manage", requireAdmin, async (_request, response) => {
        const { rows } = await pool.query(
            `SELECT ${columns} FROM events WHERE ${active} ORDER BY starts_at DESC, id`,
        );
        response.json(rows);
    });
    router.post("/:id/book", bookTickets(pool));

    router.post("/", requireAdmin, async (request, response) => {
        const input = event.parse(request.body ?? {});
        const {
            rows: [created],
        } = await writeEvent(
            pool,
            `INSERT INTO events (event_code, name, venue, category, starts_at, price_cents, seats_available)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${columns}`,
            [
                input.eventCode,
                input.name,
                input.venue,
                input.category,
                input.startsAt,
                cents(input.ticketPrice),
                input.seatsAvailable,
            ],
        );
        response.status(201).json(created);
    });

    router.put("/:id", requireAdmin, async (request, response) => {
        const id = z.uuid().parse(request.params.id);
        const input = changes.parse(request.body ?? {});
        const {
            rows: [updated],
        } = await writeEvent(
            pool,
            `UPDATE events SET event_code = COALESCE($2, event_code), name = COALESCE($3, name),
             venue = COALESCE($4, venue), category = COALESCE($5, category), starts_at = COALESCE($6, starts_at),
             price_cents = COALESCE($7, price_cents), seats_available = COALESCE($8, seats_available)
             WHERE id = $1 AND ${active} RETURNING ${columns}`,
            [
                id,
                input.eventCode,
                input.name,
                input.venue,
                input.category,
                input.startsAt,
                cents(input.ticketPrice),
                input.seatsAvailable,
            ],
        );
        if (!updated) throw new HttpError(404, "Event not found.");
        response.json(updated);
    });

    router.delete("/:id", requireAdmin, async (request, response) => {
        const id = z.uuid().parse(request.params.id);
        const { rowCount } = await pool.query(
            `UPDATE events SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1 AND ${active}`,
            [id],
        );
        if (!rowCount) throw new HttpError(404, "Event not found.");
        response.sendStatus(204);
    });

    router.post("/:id/add-seats", requireAdmin, async (request, response) => {
        const id = z.uuid().parse(request.params.id);
        const { seats: added } = z.object({ seats: seats.min(1) }).parse(request.body ?? {});
        const {
            rows: [updated],
        } = await pool.query(
            `UPDATE events SET seats_available = seats_available + $2
             WHERE id = $1 AND ${active} RETURNING ${columns}`,
            [id, added],
        );
        if (!updated) throw new HttpError(404, "Event not found.");
        response.json(updated);
    });

    return router;
}

async function writeEvent(pool: Pool, sql: string, values: unknown[]) {
    try {
        return await pool.query(sql, values);
    } catch (error) {
        if (hasPgCode(error, "23505")) throw new HttpError(409, "This event code is already in use.");
        throw error;
    }
}
