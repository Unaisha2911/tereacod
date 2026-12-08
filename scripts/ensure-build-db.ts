/**
 * TereaCOD — ensure a build-ready local database.
 *
 * Wired into `build:next` (bun run db:ensure && next build) so BUILD-TIME
 * prerendering can never bake an empty catalog: if db/tereacod.db does not
 * exist (fresh CI runner, clean checkout), the local SQLite client's
 * auto-migration creates the schema and the committed starter seed
 * (scripts/seed.ts → src/data/catalog-seed.ts) fills it with the settings,
 * navigation, legal pages, FAQs and the 18-product starter catalog — the
 * exact content production D1 carries. On a machine that already HAS the
 * database this is a no-op (seed intentionally NOT re-run: the seed's
 * upserts would resurrect deliberately deleted rows, and prerendering the
 * real local DB is exactly what we want).
 *
 * Usage: bun scripts/ensure-build-db.ts
 */

import { existsSync } from "node:fs";

const DB_PATH = new URL("../db/tereacod.db", import.meta.url).pathname;

async function main() {
  if (existsSync(DB_PATH)) {
    console.log("[ensure-build-db] db/tereacod.db present — prerender will use it as-is");
    return;
  }

  console.log("[ensure-build-db] db/tereacod.db missing — creating + seeding starter catalog");
  // First getLocalDb() auto-applies the migrations to the fresh SQLite file.
  const { getLocalDb, closeLocalDb } = await import("../src/server/db/local");
  await getLocalDb();
  await closeLocalDb();
  // Seed the committed starter content (idempotent; the file is new).
  await import("./seed");
  console.log("[ensure-build-db] build database ready");
}

main().catch((error) => {
  console.error("[ensure-build-db] FAILED — prerendering would bake an empty catalog:", error);
  process.exit(1);
});
