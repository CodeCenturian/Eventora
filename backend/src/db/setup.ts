import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { z } from "zod";
import { required } from "../config/env";

async function setup() {
    const [action, value] = process.argv.slice(2);
    const pool = new Pool({
        connectionString: process.env.DATABASE_URL_UNPOOLED || required("DATABASE_URL"),
    });
    try {
        if (action === "seed") {
            const path = resolve(__dirname, "../../database/seeds/demo.sql");
            await pool.query(await readFile(path, "utf8"));
            console.log("Demo events ready.");
        } else if (action === "promote") {
            const email = z.email().parse(value?.trim().toLowerCase());
            const { rowCount } = await pool.query("UPDATE users SET role = 'admin' WHERE email = $1", [
                email,
            ]);
            if (!rowCount) throw new Error("Register this account before promoting it.");
            console.log("Administrator access granted. Sign in again to see admin controls.");
        } else {
            throw new Error("Use db:seed or admin:promote.");
        }
    } finally {
        await pool.end();
    }
}

setup().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
