import { useState } from "react";
import { categories, eventDate, localDateTime, money } from "./api";

export function CategoryOptions() {
    return Object.entries(categories).map(([value, label]) => (
        <option key={value} value={value}>
            {label}
        </option>
    ));
}

export function EventForm({ event, busy, onSave, onClose }) {
    function submit(e) {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        const payload = {
            ...data,
            startsAt: new Date(data.startsAt).toISOString(),
            ticketPrice: Number(data.ticketPrice),
        };
        if (!event) payload.seatsAvailable = Number(data.seatsAvailable);
        onSave(payload);
    }

    return (
        <form className="panel space-y-5" onSubmit={submit}>
            <h2>{event ? "Edit event" : "Add an event"}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
                <label>
                    Event name
                    <input name="name" required maxLength={120} defaultValue={event?.name} />
                </label>
                <label>
                    Event code
                    <input
                        name="eventCode"
                        required
                        pattern="[A-Za-z0-9][A-Za-z0-9\-]{0,31}"
                        defaultValue={event?.eventCode}
                    />
                </label>
                <label>
                    Venue
                    <input name="venue" required maxLength={120} defaultValue={event?.venue} />
                </label>
                <label>
                    Category
                    <select name="category" defaultValue={event?.category}>
                        <CategoryOptions />
                    </select>
                </label>
                <label>
                    Date and time
                    <input
                        name="startsAt"
                        type="datetime-local"
                        required
                        defaultValue={event && localDateTime(event.startsAt)}
                    />
                </label>
                <label>
                    Ticket price (₹)
                    <input
                        name="ticketPrice"
                        type="number"
                        min="0"
                        max="1000000"
                        step=".01"
                        required
                        defaultValue={event?.ticketPrice}
                    />
                </label>
                {!event && (
                    <label>
                        Available seats
                        <input name="seatsAvailable" type="number" min="0" max="1000000" required />
                    </label>
                )}
            </div>
            <div className="flex flex-wrap gap-2">
                <button className="primary" disabled={busy}>
                    {busy ? "Saving…" : "Save event"}
                </button>
                <button type="button" className="secondary" onClick={onClose}>
                    Close
                </button>
            </div>
        </form>
    );
}

export function Manage({ events, busy, save, remove, addSeats }) {
    const [editing, setEditing] = useState(null);
    const [seatsFor, setSeatsFor] = useState(null);
    const [deleting, setDeleting] = useState(null);

    return (
        <section className="space-y-5">
            <div className="section-heading">
                <h1>Manage events</h1>
                <button className="primary" onClick={() => setEditing("new")}>
                    Add event
                </button>
            </div>
            {editing && (
                <EventForm
                    key={editing === "new" ? "new" : editing.id}
                    event={editing === "new" ? null : editing}
                    busy={busy}
                    onClose={() => setEditing(null)}
                    onSave={async data => {
                        if (await save(editing === "new" ? null : editing.id, data)) setEditing(null);
                    }}
                />
            )}
            {events.map(event => (
                <article className="panel space-y-3" key={event.id}>
                    <div className="section-heading">
                        <div>
                            <h2>{event.name}</h2>
                            <p className="muted">
                                {event.eventCode} · {eventDate.format(new Date(event.startsAt))} ·{" "}
                                {money.format(event.ticketPrice)} · {event.seatsAvailable} seats
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <button
                                className="secondary"
                                onClick={() => {
                                    setEditing(event);
                                    window.scrollTo(0, 0);
                                }}
                            >
                                Edit
                            </button>
                            <button
                                className="secondary"
                                onClick={() => setSeatsFor(seatsFor === event.id ? null : event.id)}
                            >
                                Add seats
                            </button>
                            <button className="secondary danger" onClick={() => setDeleting(event.id)}>
                                Delete
                            </button>
                        </div>
                    </div>
                    {seatsFor === event.id && (
                        <form
                            className="inline-action"
                            onSubmit={async e => {
                                e.preventDefault();
                                const seats = Number(new FormData(e.currentTarget).get("seats"));
                                if (await addSeats(event.id, seats)) setSeatsFor(null);
                            }}
                        >
                            <label>
                                Seats to add
                                <input name="seats" type="number" min="1" max="1000000" required />
                            </label>
                            <button className="primary" disabled={busy}>
                                Save seats
                            </button>
                        </form>
                    )}
                    {deleting === event.id && (
                        <div className="inline-action">
                            <p>Delete {event.name}?</p>
                            <button
                                className="secondary danger"
                                disabled={busy}
                                onClick={() => remove(event.id)}
                            >
                                Delete event
                            </button>
                            <button className="secondary" onClick={() => setDeleting(null)}>
                                Keep event
                            </button>
                        </div>
                    )}
                </article>
            ))}
            {!events.length && <p className="empty">No events to manage yet.</p>}
        </section>
    );
}
