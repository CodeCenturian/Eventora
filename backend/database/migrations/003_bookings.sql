ALTER TABLE events ALTER COLUMN seats_available TYPE bigint;

CREATE TABLE bookings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id),
    event_id uuid NOT NULL REFERENCES events (id),
    tickets integer NOT NULL CHECK (tickets > 0),
    total_cents bigint NOT NULL CHECK (total_cents >= 0),
    booked_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled'))
);

CREATE INDEX bookings_user_idx ON bookings (user_id, booked_at DESC);
