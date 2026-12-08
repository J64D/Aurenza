import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { loadLocalEnvironment } from "./load-local-env.js";

loadLocalEnvironment();

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL must be configured");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  await pool.query("CREATE SEQUENCE IF NOT EXISTS purchase_order_number_seq START 210");
  const schema = await readFile(resolve(process.cwd(), "migrations/001_initial.sql"), "utf8");
  await pool.query(schema);
  console.log("Aurenza database schema is up to date");
} finally {
  await pool.end();
}
