import { resolve } from "node:path";
import { config } from "dotenv";

config({ path: resolve(__dirname, "../../../.env"), quiet: true });

export function required(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`Set ${name} in the project root .env file.`);
    return value;
}
