import type { Pool, PoolClient } from "pg";

export async function inTransaction<T>(pool: Pool, operation: (client: PoolClient) => Promise<T>) {
    const client = await pool.connect();
    let discardClient = false;
    try {
        await client.query("BEGIN");
        const result = await operation(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK").catch(() => { discardClient = true; });
        throw error;
    } finally {
        client.release(discardClient);
    }
}
