import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { required } from "./config";

export async function migrate(pool: Pool) {
    const directory = resolve(__dirname, "../database/migrations");
    const files = (await readdir(directory)).filter(file => file.endsWith(".sql")).sort();
    const client = await pool.connect();

    try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(384729)");
        await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)");
        for (const file of files) {
            const { rowCount } = await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [file]);
            if (rowCount) continue;
            await client.query(await readFile(resolve(directory, file), "utf8"));
            await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        }
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

if (require.main === module) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED || required("DATABASE_URL") });
    migrate(pool).then(() => console.log("Database migrations applied.")).catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    }).finally(() => pool.end());
}
