/**
 * IndexNow bulk submit — announces every indexable URL (the same URL set
 * the sitemap exposes) to IndexNow in one POST. Run after a redeploy or
 * a big catalog change:
 *
 *   NODE_ENV=production bun scripts/indexnow-submit.ts
 *
 * (NODE_ENV=production is required: notifyIndexNow is a no-op in dev so
 * localhost pings never leave the machine — the keyLocation URL must be
 * reachable on the real host.)
 */
import { allProductSlugs } from "../src/server/repos/catalog";
import { getBrands, getCategories } from "../src/server/data";
import { ORIGIN_LINES } from "../src/lib/catalog-origin";
import { notifyIndexNow } from "../src/server/indexnow";

async function main() {
  const staticPaths = [
    "/",
    "/discover",
    "/collections",
    "/brand",
    "/about",
    "/help",
    "/help/faq",
    "/safety",
    "/compliance",
    "/contact",
    "/legal/terms",
    "/legal/privacy",
    "/legal/cookies",
    "/legal/consumer-information",
  ];

  const [categories, brands, products] = await Promise.all([
    getCategories().catch(() => []),
    getBrands().catch(() => []),
    allProductSlugs().catch(() => []),
  ]);

  const paths = [
    ...staticPaths,
    ...categories.map((c) => `/collections/${c.slug}`),
    ...brands.map((b) => `/brand/${b.slug}`),
    ...ORIGIN_LINES.map((line) => `/origin/${line.slug}`),
    ...products.map((p) => `/products/${p.slug}`),
  ];

  console.log(`Submitting ${paths.length} URLs to IndexNow…`);
  await notifyIndexNow(paths);
  console.log("Done.");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
