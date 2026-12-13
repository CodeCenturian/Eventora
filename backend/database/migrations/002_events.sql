CREATE TABLE events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_code text NOT NULL UNIQUE,
    name text NOT NULL,
    venue text NOT NULL,
    category text NOT NULL CHECK (category IN ('concert', 'conference', 'sports', 'theatre')),
    starts_at timestamptz NOT NULL,
    price_cents integer NOT NULL CHECK (price_cents BETWEEN 0 AND 100000000),
    seats_available integer NOT NULL CHECK (seats_available >= 0),
    deleted_at timestamptz
);

CREATE INDEX events_upcoming_idx ON events (starts_at) WHERE deleted_at IS NULL;
