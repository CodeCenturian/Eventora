import type { Pool, PoolClient } from "pg";

export function hasPgCode(error: unknown, code: string) {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

export async function inTransaction<T>(pool: Pool, operation: (client: PoolClient) => Promise<T>) {
    const client = await pool.connect();
    let discardClient = false;
    try {
        await client.query("BEGIN");
        const result = await operation(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {
            discardClient = true;
        });
        throw error;
    } finally {
        client.release(discardClient);
    }
}
