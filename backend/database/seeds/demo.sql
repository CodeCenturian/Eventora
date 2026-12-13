INSERT INTO events (event_code, name, venue, category, starts_at, price_cents, seats_available)
VALUES
    ('DEMO-01', 'After Hours Sessions', 'The Courtyard, Bengaluru', 'concert', date_trunc('day', now()) + interval '14 days 19 hours', 125000, 42),
    ('DEMO-02', 'Design for Tomorrow', 'Bangalore International Centre', 'conference', date_trunc('day', now()) + interval '18 days 10 hours', 79900, 26),
    ('DEMO-03', 'A Midsummer Evening', 'Ranga Shankara, Bengaluru', 'theatre', date_trunc('day', now()) + interval '21 days 18 hours', 95000, 18),
    ('DEMO-04', 'City Derby', 'Kanteerava Stadium, Bengaluru', 'sports', date_trunc('day', now()) + interval '24 days 16 hours', 65000, 0)
ON CONFLICT (event_code) DO NOTHING;
