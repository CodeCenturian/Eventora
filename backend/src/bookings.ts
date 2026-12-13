import { Router, type RequestHandler } from "express";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { HttpError } from "./http";

const ticketRequest = z.object({ tickets: z.number().int().min(1).max(2147483647) });
const bookingColumns = `b.id, b.user_id AS "userId", b.event_id AS "eventId", b.tickets,
    b.total_cents::float8 / 100 AS "totalPrice", b.booked_at AS "bookedAt", b.status`;

async function transaction<T>(pool: Pool, operation: (client: PoolClient) => Promise<T>) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await operation(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

export function bookTickets(pool: Pool): RequestHandler {
    return async (request, response) => {
        const eventId = z.uuid().parse(request.params.id);
        const { tickets } = ticketRequest.parse(request.body ?? {});
        const userId = response.locals.user.id;

        const booking = await transaction(pool, async client => {
            const { rows: [event] } = await client.query(
                `SELECT starts_at, price_cents, seats_available FROM events
                 WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`, [eventId],
            );
            if (!event) throw new HttpError(404, "Event not found.");
            if (event.starts_at.getTime() <= Date.now()) throw new HttpError(409, "This event has already started.");
            if (tickets > Number(event.seats_available)) throw new HttpError(409, "There are not enough seats available.");

            await client.query("UPDATE events SET seats_available = seats_available - $2 WHERE id = $1", [eventId, tickets]);
            const { rows: [created] } = await client.query(
                `INSERT INTO bookings AS b (user_id, event_id, tickets, total_cents)
                 VALUES ($1, $2, $3, $4::bigint * $3::integer) RETURNING ${bookingColumns}`,
                [userId, eventId, tickets, event.price_cents],
            );
            return created;
        });
        response.status(201).json(booking);
    };
}

export function bookingRoutes(pool: Pool, auth: RequestHandler) {
    const router = Router();
    router.use(auth);

    router.get("/me", async (_request, response) => {
        const { rows } = await pool.query(
            `SELECT ${bookingColumns}, e.name AS "eventName", e.venue, e.starts_at AS "startsAt"
             FROM bookings b JOIN events e ON e.id = b.event_id
             WHERE b.user_id = $1 ORDER BY b.booked_at DESC, b.id`,
            [response.locals.user.id],
        );
        response.json(rows);
    });

    router.post("/:id/cancel", async (request, response) => {
        const id = z.uuid().parse(request.params.id);
        const userId = response.locals.user.id;
        const booking = await transaction(pool, async client => {
            const { rows: [record] } = await client.query(
                "SELECT event_id, tickets, status FROM bookings WHERE id = $1 AND user_id = $2 FOR UPDATE", [id, userId],
            );
            if (!record) throw new HttpError(404, "Booking not found.");
            if (record.status === "cancelled") throw new HttpError(409, "This booking is already cancelled.");

            const { rows: [event] } = await client.query("SELECT starts_at FROM events WHERE id = $1 FOR UPDATE", [record.event_id]);
            if (event.starts_at.getTime() <= Date.now()) throw new HttpError(409, "This event has already started.");

            await client.query("UPDATE events SET seats_available = seats_available + $2 WHERE id = $1", [record.event_id, record.tickets]);
            const { rows: [cancelled] } = await client.query(
                `UPDATE bookings AS b SET status = 'cancelled' WHERE id = $1 RETURNING ${bookingColumns}`, [id],
            );
            return cancelled;
        });
        response.json(booking);
    });
    return router;
}
