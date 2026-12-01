/**
 * Seeds the database only when it is empty. Used by the Docker entrypoint so
 * restarting the container never wipes operational data.
 * Run: node scripts/seed-if-empty.mjs
 */
import { execSync } from "node:child_process";
import Database from "better-sqlite3";

const url = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
const dbPath = url.replace(/^file:/, "");

let count = 0;
try {
  const db = new Database(dbPath, { readonly: true });
  count = db.prepare("SELECT COUNT(*) AS c FROM Incident").get().c;
  db.close();
} catch {
  count = 0; // table missing / fresh database
}

if (count > 0) {
  console.log(`[seed-if-empty] database already has ${count} incident(s) — skipping seed.`);
  process.exit(0);
}

console.log("[seed-if-empty] empty database — running seed…");
execSync("npx prisma db seed", { stdio: "inherit" });
