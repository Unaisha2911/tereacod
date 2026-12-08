/**
 * TereaCOD — sync the live DB's product descriptions to the structured
 * seed text (src/data/catalog-seed.ts + product-description-blocks.ts).
 *
 * The product page renders Description through RichText, which restores
 * real formatting: blank lines → paragraphs, "- " lines → bullet lists,
 * "1. " → numbered lists. This one-off (idempotent) migration upgrades
 * the existing prose-only rows to the structured text without a re-seed:
 *
 *   bun scripts/enrich-descriptions.ts
 *
 * Only the `description` column changes — prices, stock, variants and any
 * other admin data stay untouched. Re-running is safe (no-op once the
 * text matches).
 */

import { getLocalDb, closeLocalDb } from "../src/server/db/local";
import { CATALOG_SEED_PRODUCTS } from "../src/data/catalog-seed";

const db = (await getLocalDb()).raw();
const now = new Date().toISOString();

let updated = 0;
let skipped = 0;

for (const product of CATALOG_SEED_PRODUCTS) {
  const row = db
    .prepare("SELECT id, description FROM products WHERE slug = ?")
    .get(product.slug) as { id: string; description: string } | undefined;

  if (!row) {
    console.log(`  · ${product.slug} — not in DB, skipped`);
    skipped++;
    continue;
  }

  if (row.description === product.description) {
    skipped++;
    continue;
  }

  db.prepare(
    "UPDATE products SET description = ?, updated_at = ? WHERE id = ?"
  ).run(product.description, now, row.id);
  updated++;
  console.log(`  ✓ ${product.slug} — description restructured`);
}

console.log(`Done: ${updated} updated, ${skipped} unchanged of ${CATALOG_SEED_PRODUCTS.length} seed products.`);
closeLocalDb();
