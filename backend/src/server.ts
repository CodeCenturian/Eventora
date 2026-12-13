import "./config";
import { Pool } from "pg";
import { createApp } from "./app";
import { required } from "./config";

const port = Number(process.env.PORT || 5000);
const secret = required("JWT_SECRET");
if (Buffer.byteLength(secret) < 32) throw new Error("JWT_SECRET must be at least 32 bytes.");

const pool = new Pool({ connectionString: required("DATABASE_URL"), connectionTimeoutMillis: 10_000 });
pool.on("error", error => console.error("Postgres connection error", error.message));
const server = createApp(pool, secret).listen(port, () => {
    console.log(`Server running on port ${port}`);
});

function stop() {
    server.close(() => { void pool.end(); });
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
