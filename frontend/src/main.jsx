import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, categories, eventDate, money, upcoming } from "./api";
import { CategoryOptions, Manage } from "./manage";
import "./style.css";

const storageKey = "eventora-session";

function savedSession() {
    try {
        return JSON.parse(sessionStorage.getItem(storageKey));
    } catch {
        return null;
    }
}

function Brand() {
    return (
        <span className="brand">
            <span className="brand-mark" aria-hidden="true">
                ✦
            </span>
            Eventora
        </span>
    );
}

function Auth({ onSuccess }) {
    const [register, setRegister] = useState(false);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function submit(e) {
        e.preventDefault();
        setError("");
        setBusy(true);
        try {
            const body = Object.fromEntries(new FormData(e.currentTarget));
            onSuccess(await api(register ? "/auth/register" : "/auth/login", { method: "POST", body }));
        } catch (error) {
            setError(error.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="shell auth-shell">
            <div className="hero auth-hero">
                <div>
                    <p>Event tickets</p>
                    <h1>
                        Plans worth
                        <br />
                        showing up for.
                    </h1>
                </div>
                <div className="poster" aria-hidden="true">
                    <span>✦</span>
                    <i />
                </div>
            </div>
            <section className="panel auth-panel">
                <h2>{register ? "Create your account" : "Sign in"}</h2>
                <form className="grid gap-4" onSubmit={submit}>
                    <label>
                        Email address
                        <input type="email" name="email" required autoComplete="email" />
                    </label>
                    <label>
                        Password
                        <input
                            type="password"
                            name="password"
                            required
                            minLength={register ? 8 : 1}
                            autoComplete={register ? "new-password" : "current-password"}
                        />
                    </label>
                    {error && (
                        <p className="error" role="alert">
                            {error}
                        </p>
                    )}
                    <button className="primary" disabled={busy}>
                        {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
                    </button>
                </form>
                <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => {
                        setRegister(!register);
                        setError("");
                    }}
                >
                    {register ? "Already have an account? Sign in" : "New to Eventora? Create an account"}
                </button>
            </section>
        </main>
    );
}

function Filters({ query, onSearch }) {
    function submit(e) {
        e.preventDefault();
        const params = new URLSearchParams();
        for (const [key, value] of new FormData(e.currentTarget)) {
            if (!value.trim()) continue;
            if (key === "dateFrom" || key === "dateTo") {
                const time = key === "dateTo" ? "23:59:59.999" : "00:00:00";
                params.set(key, new Date(`${value}T${time}`).toISOString());
            } else params.set(key, value.trim());
        }
        onSearch(params.toString());
    }

    return (
        <form className="panel filters" onSubmit={submit}>
            <div className="filter-grid">
                <label>
                    Event name
                    <input name="name" placeholder="Search events" />
                </label>
                <label>
                    Venue
                    <input name="venue" placeholder="Any venue" />
                </label>
                <label>
                    Category
                    <select name="category">
                        <option value="">All categories</option>
                        <CategoryOptions />
                    </select>
                </label>
            </div>
            <details>
                <summary>Dates and prices</summary>
                <div className="filter-grid advanced">
                    <label>
                        From
                        <input name="dateFrom" type="date" />
                    </label>
                    <label>
                        To
                        <input name="dateTo" type="date" />
                    </label>
                    <label>
                        Min price (₹)
                        <input name="minPrice" type="number" min="0" step=".01" />
                    </label>
                    <label>
                        Max price (₹)
                        <input name="maxPrice" type="number" min="0" step=".01" />
                    </label>
                </div>
            </details>
            <div className="flex flex-wrap gap-2">
                <button className="primary">Search events</button>
                {query && (
                    <button className="secondary" type="reset" onClick={() => onSearch("")}>
                        Clear filters
                    </button>
                )}
            </div>
        </form>
    );
}

const artwork = { concert: "✷", conference: "✳", sports: "◎", theatre: "✦" };

function EventCard({ event, onBook }) {
    const active = upcoming(event.startsAt);
    return (
        <article className="event-card">
            <div className={`event-art ${event.category}`}>
                <span className="category">{categories[event.category]}</span>
                <span className="event-glyph" aria-hidden="true">
                    {artwork[event.category]}
                </span>
            </div>
            <div className="card-body">
                <time dateTime={event.startsAt}>{eventDate.format(new Date(event.startsAt))}</time>
                <h3>{event.name}</h3>
                <p className="muted">{event.venue}</p>
                <div className="card-bottom">
                    <div>
                        <strong>{money.format(event.ticketPrice)}</strong>
                        <p className="muted">{event.seatsAvailable} seats left</p>
                    </div>
                    <button
                        className="primary"
                        onClick={() => onBook(event)}
                        disabled={!active || event.seatsAvailable === 0}
                    >
                        {!active ? "Started" : event.seatsAvailable === 0 ? "Sold out" : "Book"}
                    </button>
                </div>
            </div>
        </article>
    );
}

function Checkout({ event, busy, error, close, confirm }) {
    const dialog = useRef(null);
    const [tickets, setTickets] = useState(1);
    useEffect(() => {
        dialog.current.showModal();
    }, []);

    return (
        <dialog
            ref={dialog}
            onCancel={e => {
                e.preventDefault();
                if (!busy) close();
            }}
        >
            <form
                className="grid gap-4"
                onSubmit={e => {
                    e.preventDefault();
                    confirm(tickets);
                }}
            >
                <h2>Book {event.name}</h2>
                <p className="muted">
                    {eventDate.format(new Date(event.startsAt))} · {event.venue}
                </p>
                <label>
                    Tickets
                    <input
                        autoFocus
                        type="number"
                        name="tickets"
                        min="1"
                        max={event.seatsAvailable}
                        required
                        value={tickets}
                        onChange={e => setTickets(e.target.value)}
                    />
                </label>
                <p>
                    Total <strong>{money.format(event.ticketPrice * tickets)}</strong>
                </p>
                {error && (
                    <p className="error" role="alert">
                        {error}
                    </p>
                )}
                <div className="flex flex-wrap gap-2">
                    <button className="primary" disabled={busy || !upcoming(event.startsAt)}>
                        Confirm booking
                    </button>
                    <button className="secondary" type="button" disabled={busy} onClick={close}>
                        Close
                    </button>
                </div>
            </form>
        </dialog>
    );
}

function Bookings({ records, busy, onCancel }) {
    const [confirm, setConfirm] = useState(null);
    return (
        <section className="space-y-4">
            <h1>My bookings</h1>
            {!records.length && (
                <p className="empty">Your tickets will appear here after you book an event.</p>
            )}
            {records.map(booking => (
                <article className="panel booking-row" key={booking.id}>
                    <div>
                        <p className={`status ${booking.status}`}>{booking.status}</p>
                        <h2>{booking.eventName}</h2>
                        <p className="muted">
                            {eventDate.format(new Date(booking.startsAt))} · {booking.venue}
                        </p>
                        <p>
                            {booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"} ·{" "}
                            {money.format(booking.totalPrice)}
                        </p>
                    </div>
                    {booking.status === "confirmed" &&
                        upcoming(booking.startsAt) &&
                        (confirm === booking.id ? (
                            <div className="flex flex-wrap gap-2">
                                <button
                                    className="secondary danger"
                                    disabled={busy}
                                    onClick={async () => {
                                        if (await onCancel(booking.id)) setConfirm(null);
                                    }}
                                >
                                    Confirm cancellation
                                </button>
                                <button className="secondary" onClick={() => setConfirm(null)}>
                                    Keep booking
                                </button>
                            </div>
                        ) : (
                            <button className="secondary" onClick={() => setConfirm(booking.id)}>
                                Cancel booking
                            </button>
                        ))}
                </article>
            ))}
        </section>
    );
}

function Dashboard({ session, onSignOut }) {
    const [view, setView] = useState("events");
    const [query, setQuery] = useState("");
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [checkout, setCheckout] = useState(null);
    const [checkoutError, setCheckoutError] = useState("");
    const [, setClock] = useState(0);
    const token = session.token;
    const path =
        view === "bookings"
            ? "/bookings/me"
            : view === "manage"
              ? "/events/manage"
              : query
                ? `/events/search?${query}`
                : "/events";

    useEffect(() => {
        const timer = setInterval(() => setClock(value => value + 1), 15_000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        api(path, { token, signal: controller.signal })
            .then(records => setResult({ path, revision, records }))
            .catch(error => {
                if (controller.signal.aborted) return;
                if (error.status === 401) onSignOut();
                else {
                    setResult({ path, revision, records: [], failed: true });
                    setError(error.message);
                }
            });
        return () => controller.abort();
    }, [path, token, revision, onSignOut]);

    async function mutate(target, method, body, message, report = setError) {
        setBusy(true);
        setError("");
        setNotice("");
        report("");
        try {
            await api(target, { token, method, body });
            setRevision(value => value + 1);
            setNotice(message);
            return true;
        } catch (error) {
            if (error.status === 401) onSignOut();
            else report(error.message);
            return false;
        } finally {
            setBusy(false);
        }
    }

    function navigate(value) {
        if (value !== "events") setQuery("");
        setError("");
        setNotice("");
        setView(value);
    }

    const loaded = result?.path === path && result?.revision === revision;
    const records = result?.path === path ? result.records : [];

    return (
        <>
            <header className="site-header">
                <div className="shell nav">
                    <Brand />
                    <nav aria-label="Main navigation">
                        <button
                            aria-current={view === "events" ? "page" : undefined}
                            onClick={() => navigate("events")}
                        >
                            Explore events
                        </button>
                        <button
                            aria-current={view === "bookings" ? "page" : undefined}
                            onClick={() => navigate("bookings")}
                        >
                            My bookings
                        </button>
                        {session.user.role === "admin" && (
                            <button
                                aria-current={view === "manage" ? "page" : undefined}
                                onClick={() => navigate("manage")}
                            >
                                Manage
                            </button>
                        )}
                    </nav>
                    <button className="secondary sign-out" onClick={onSignOut}>
                        Sign out
                    </button>
                </div>
            </header>
            <main className="shell dashboard">
                {view === "events" && (
                    <>
                        <section className="hero">
                            <div>
                                <p>Explore events</p>
                                <h1>
                                    Find your
                                    <br />
                                    next event.
                                </h1>
                            </div>
                            <div className="poster" aria-hidden="true">
                                <span>✦</span>
                                <i />
                            </div>
                        </section>
                        <Filters
                            query={query}
                            onSearch={value => {
                                setError("");
                                setNotice("");
                                setQuery(value);
                                setRevision(revision => revision + 1);
                            }}
                        />
                    </>
                )}
                {notice && (
                    <p className="notice" role="status">
                        {notice}
                    </p>
                )}
                {error && (
                    <p className="error" role="alert">
                        {error}
                    </p>
                )}
                {!loaded && (
                    <p className="muted" role="status">
                        Loading…
                    </p>
                )}
                {view === "events" && (
                    <section className="space-y-4">
                        <h2>{query ? "Search results" : "Upcoming events"}</h2>
                        {loaded && !result.failed && !records.length && (
                            <p className="empty">
                                {query
                                    ? "No events match these filters."
                                    : "There are no upcoming events yet."}
                            </p>
                        )}
                        <div className="event-grid">
                            {records.map(event => (
                                <EventCard
                                    key={event.id}
                                    event={event}
                                    onBook={event => {
                                        setCheckoutError("");
                                        setCheckout(event);
                                    }}
                                />
                            ))}
                        </div>
                    </section>
                )}
                {view === "bookings" && (loaded || records.length > 0) && !result?.failed && (
                    <Bookings
                        records={records}
                        busy={busy}
                        onCancel={id =>
                            mutate(`/bookings/${id}/cancel`, "POST", undefined, "Booking cancelled.")
                        }
                    />
                )}
                {view === "manage" && (
                    <Manage
                        events={records}
                        busy={busy}
                        save={(id, body) =>
                            mutate(
                                id ? `/events/${id}` : "/events",
                                id ? "PUT" : "POST",
                                body,
                                id ? "Event updated." : "Event added.",
                            )
                        }
                        remove={id => mutate(`/events/${id}`, "DELETE", undefined, "Event deleted.")}
                        addSeats={(id, seats) =>
                            mutate(`/events/${id}/add-seats`, "POST", { seats }, "Seats added.")
                        }
                    />
                )}
                {checkout && (
                    <Checkout
                        event={checkout}
                        busy={busy}
                        error={checkoutError}
                        close={() => setCheckout(null)}
                        confirm={async tickets => {
                            if (
                                await mutate(
                                    `/events/${checkout.id}/book`,
                                    "POST",
                                    { tickets: Number(tickets) },
                                    "Tickets booked. See My bookings.",
                                    setCheckoutError,
                                )
                            )
                                setCheckout(null);
                        }}
                    />
                )}
            </main>
        </>
    );
}

function App() {
    const [session, setSession] = useState(savedSession);
    const signOut = useRef(() => {
        sessionStorage.removeItem(storageKey);
        setSession(null);
    }).current;

    if (!session)
        return (
            <>
                <header className="site-header">
                    <div className="shell nav">
                        <Brand />
                    </div>
                </header>
                <Auth
                    onSuccess={session => {
                        sessionStorage.setItem(storageKey, JSON.stringify(session));
                        setSession(session);
                    }}
                />
            </>
        );
    return <Dashboard session={session} onSignOut={signOut} />;
}

createRoot(document.getElementById("root")).render(<App />);
