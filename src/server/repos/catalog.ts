/**
 * TereaCOD — catalog repository (products, categories, brands, search).
 *
 * Maps D1 rows onto the exact UI contracts in src/types (CatalogItem,
 * CatalogCategory, Brand, Paginated). All list endpoints hydrate child
 * collections (images/variants/specs/faqs/related) in bounded IN queries —
 * no N+1 per item.
 */

import { getDb } from "@/server/db/client";
import { cacheGet, cacheSet, cached, invalidateCache, CACHE_TTL } from "@/server/cache";
import { revalidatePath } from "next/cache";

/**
 * Revalidate the ISR storefront pages after any catalog mutation.
 * `invalidateCache("catalog:")` flushes the per-isolate L1 + colo L2 repo
 * caches, but NOT the OpenNext R2 incremental-cache HTML that ISR pages are
 * served from — without this, a freshly edited product/brand/category stays
 * stale on cached pages for up to the page's `revalidate` window (300s).
 * `revalidatePath` marks the R2 entries stale so the NEXT view re-renders
 * live. Catalog edits are infrequent admin operations, so revalidating the
 * whole storefront surface (not just one slug) is cheap and guarantees every
 * listing/PDP reflects the edit immediately.
 */
export function revalidateStorefrontCatalog(): void {
  revalidatePath("/");
  revalidatePath("/collections");
  revalidatePath("/collections/[slug]", "page");
  revalidatePath("/brand");
  revalidatePath("/brand/[slug]", "page");
  revalidatePath("/discover");
  revalidatePath("/products/[slug]", "page");
}
import type {
  AdminProductDetail,
  AdminProductImage,
  AdminProductListResult,
  AdminProductPatch,
  AdminProductSpecGroup,
  AdminProductSummary,
  AdminProductVariant,
  Availability,
  Brand,
  CatalogCategory,
  CatalogItem,
  ConformityInfo,
  DocumentRef,
  ItemVariant,
  Paginated,
  SpecificationGroup,
} from "@/types";
import type { SortKey } from "@/lib/catalog-sort";
import { composeSearchKeywords } from "@/lib/search-keywords";
import { ORIGIN_LINES } from "@/lib/catalog-origin";
import { filsToAED } from "@/server/money";
import { newId } from "@/server/ids";

/* ------------------------------ row mappers ------------------------------ */

interface ProductRow {
  id: string;
  slug: string;
  name: string;
  brand_id: string;
  category_id: string;
  sku: string;
  model: string | null;
  tagline: string;
  description: string;
  price_cents: number;
  compare_at_cents: number | null;
  editorial_availability: string | null;
  low_stock_threshold: number;
  is_featured: number;
  is_new: number;
  nicotine_strength: string | null;
  age_restricted: number;
  origin: string | null;
  compatibility_json: string | null;
  conformity_json: string | null;
  warnings_json: string | null;
  keywords: string | null;
  published_at: string | null;
  brand_name: string;
  category_slug: string;
  available_qty: number | null;
  variant_unavailable: number | null;
  /** bm25 rank — present only on the relevance-ranked search SELECT. */
  search_rank?: number;
}

function deriveAvailability(row: ProductRow): Availability {
  if (row.editorial_availability === "unavailable") return "unavailable";
  const qty = row.available_qty ?? 0;
  if (qty <= 0) return "out_of_stock";
  if (qty <= row.low_stock_threshold) return "low_stock";
  return "in_stock";
}

function parseJsonArray<T>(raw: string | null): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

/* --------------------------- child hydration ----------------------------- */

async function hydrate(rows: ProductRow[]): Promise<CatalogItem[]> {
  if (rows.length === 0) return [];
  const db = await getDb();
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => "?").join(",");

  // DEGRADED-READ PATTERN: every child fan-out read is individually guarded.
  // A deployment whose remote D1 is missing a table (pending migration) or a
  // transient D1 failure must degrade to "fewer card details", NEVER abort
  // the whole hydrate — an unguarded throw here crashes EVERY storefront
  // view (list, detail, cart mirror) with React error #441 / CF 1102.
  const [imageRows, variantRows, groupRows, faqRows, relatedRows, ratingRows] = await Promise.all([
    db
      .all<{ product_id: string; url: string; alt: string | null }>(
        `SELECT pi.product_id, m.url, pi.alt
       FROM product_images pi JOIN media_assets m ON m.id = pi.media_asset_id
       WHERE pi.product_id IN (${placeholders})
       ORDER BY pi.product_id, pi.position`,
        ids
      )
      .catch((): Array<{ product_id: string; url: string; alt: string | null }> => []),
    db
      .all<{
        id: string;
        product_id: string;
        label: string;
        type: string;
        swatch: string | null;
        meta: string | null;
        available: number;
        price_delta_cents: number;
        image_url: string | null;
      }>(
        `SELECT pv.id, pv.product_id, pv.label, pv.type, pv.swatch, pv.meta,
              pv.available, pv.price_delta_cents, m.url AS image_url
       FROM product_variants pv
       LEFT JOIN media_assets m ON m.id = pv.image_media_id
       WHERE pv.product_id IN (${placeholders}) ORDER BY pv.product_id, pv.position`,
        ids
      )
      .catch(
        (): Array<{
          id: string;
          product_id: string;
          label: string;
          type: string;
          swatch: string | null;
          meta: string | null;
          available: number;
          price_delta_cents: number;
          image_url: string | null;
        }> => []
      ),
    db
      .all<{ id: string; product_id: string; title: string; label: string; value: string }>(
        `SELECT g.id, g.product_id, g.title, e.label, e.value
       FROM product_spec_groups g
       JOIN product_spec_entries e ON e.group_id = g.id
       WHERE g.product_id IN (${placeholders})
       ORDER BY g.product_id, g.position, e.position`,
        ids
      )
      .catch((): Array<{ id: string; product_id: string; title: string; label: string; value: string }> => []),
    db
      .all<{ product_id: string; question: string; answer: string }>(
        `SELECT product_id, question, answer FROM product_faqs
       WHERE product_id IN (${placeholders}) ORDER BY product_id, position`,
        ids
      )
      .catch((): Array<{ product_id: string; question: string; answer: string }> => []),
    db
      .all<{ product_id: string; slug: string }>(
        `SELECT r.product_id, p.slug FROM product_related r
       JOIN products p ON p.id = r.related_product_id
       WHERE r.product_id IN (${placeholders}) ORDER BY r.product_id, r.position`,
        ids
      )
      .catch((): Array<{ product_id: string; slug: string }> => []),
    // Owner-curated ratings (product_ratings, migration 0008). The .catch
    // keeps pre-migration deployments rendering: a missing table resolves
    // to "every product unrated" instead of failing the whole hydrate.
    db
      .all<{ product_id: string; rating_value: number; rating_count: number }>(
        `SELECT product_id, rating_value, rating_count
       FROM product_ratings WHERE product_id IN (${placeholders})`,
        ids
      )
      .catch((): Array<{ product_id: string; rating_value: number; rating_count: number }> => []),
  ]);

  const ratingsBy = new Map<string, { value: number; count: number }>();
  for (const r of ratingRows) {
    // Defensive bounds mirror the CHECK constraints — a corrupted/legacy row
    // must never leak into visible stars or Product JSON-LD. REAL storage
    // surfaces float artifacts (4.6 -> 4.599999904632568), so the value is
    // normalised to one decimal here — the only precision ratings use.
    const value = Math.round(r.rating_value * 10) / 10;
    if (value >= 0.5 && value <= 5 && r.rating_count >= 1) {
      ratingsBy.set(r.product_id, { value, count: r.rating_count });
    }
  }

  const imagesBy = new Map<string, string[]>();
  for (const img of imageRows) {
    const list = imagesBy.get(img.product_id) ?? [];
    list.push(img.url);
    imagesBy.set(img.product_id, list);
  }

  const variantsBy = new Map<string, ItemVariant[]>();
  for (const v of variantRows) {
    const list = variantsBy.get(v.product_id) ?? [];
    list.push({
      id: v.id,
      label: v.label,
      type: v.type as ItemVariant["type"],
      swatch: v.swatch ?? undefined,
      available: v.available === 1,
      meta: v.meta ?? undefined,
      ...(v.price_delta_cents !== 0 ? { priceDelta: filsToAED(v.price_delta_cents) } : {}),
      ...(v.image_url ? { imageUrl: v.image_url } : {}),
    });
    variantsBy.set(v.product_id, list);
  }

  // FEATURED-IMAGE FALLBACK for per-origin-only listings. Product photos and
  // variant photos live in two independent channels (product_images vs
  // product_variants.image_media_id). A multi-origin product authored with
  // per-origin photos ONLY used to surface CatalogItem.images = [] — every
  // card grid rendered "Image unavailable", the product gallery fell back to
  // the placeholder, and OG/JSON-LD lost imagery. The owner's expectation:
  // the FIRST origin's photo automatically becomes the featured image.
  // Preference order per product (variantRows arrive ORDER BY product_id,
  // position, so first-match = lowest position):
  //   1. first AVAILABLE origin variant with a photo (matches the origin the
  //      product page auto-selects via initialVariantSelection);
  //   2. first origin variant with a photo (any availability);
  //   3. first variant of ANY type with a photo (colour-only listings).
  // Authored product_images rows always win — the fallback seeds ONLY the
  // products whose gallery channel is empty.
  const variantFallbackBy = new Map<string, string>();
  for (const v of variantRows) {
    if (variantFallbackBy.has(v.product_id)) continue;
    if (v.type === "origin" && v.available === 1 && v.image_url) {
      variantFallbackBy.set(v.product_id, v.image_url);
    }
  }
  for (const v of variantRows) {
    if (variantFallbackBy.has(v.product_id)) continue;
    if (v.type === "origin" && v.image_url) {
      variantFallbackBy.set(v.product_id, v.image_url);
    }
  }
  for (const v of variantRows) {
    if (variantFallbackBy.has(v.product_id)) continue;
    if (v.image_url) variantFallbackBy.set(v.product_id, v.image_url);
  }

  const specsBy = new Map<string, SpecificationGroup[]>();
  const groupsByProduct = new Map<string, Map<string, SpecificationGroup>>();
  for (const g of groupRows) {
    let groups = groupsByProduct.get(g.product_id);
    if (!groups) {
      groups = new Map();
      groupsByProduct.set(g.product_id, groups);
    }
    let group = groups.get(g.id);
    if (!group) {
      group = { title: g.title, entries: [] };
      groups.set(g.id, group);
    }
    group.entries.push({ label: g.label, value: g.value });
  }
  for (const [productId, groups] of groupsByProduct) {
    specsBy.set(productId, [...groups.values()]);
  }

  const faqsBy = new Map<string, Array<{ question: string; answer: string }>>();
  for (const f of faqRows) {
    const list = faqsBy.get(f.product_id) ?? [];
    list.push({ question: f.question, answer: f.answer });
    faqsBy.set(f.product_id, list);
  }

  const relatedBy = new Map<string, string[]>();
  for (const r of relatedRows) {
    const list = relatedBy.get(r.product_id) ?? [];
    list.push(r.slug);
    relatedBy.set(r.product_id, list);
  }

  return rows.map((row) => {
    const item: CatalogItem = {
      id: row.id,
      slug: row.slug,
      name: row.name,
      brand: row.brand_name,
      categorySlug: row.category_slug,
      sku: row.sku,
      model: row.model ?? undefined,
      tagline: row.tagline,
      description: row.description,
      price: filsToAED(row.price_cents),
      compareAtPrice: row.compare_at_cents === null ? undefined : filsToAED(row.compare_at_cents),
      images:
        imagesBy.get(row.id) ??
        (variantFallbackBy.has(row.id) ? [variantFallbackBy.get(row.id) as string] : []),
      specs: specsBy.get(row.id) ?? [],
      variants: variantsBy.get(row.id) ?? [],
      compatibility: parseJsonArray<string>(row.compatibility_json).length
        ? parseJsonArray<string>(row.compatibility_json)
        : undefined,
      origin: row.origin ?? undefined,
      conformity: parseJsonArray<ConformityInfo>(row.conformity_json),
      warnings: parseJsonArray<string>(row.warnings_json),
      documents: [] as DocumentRef[],
      availability: deriveAvailability(row),
      featured: row.is_featured === 1,
      isNew: row.is_new === 1,
      nicotineStrength: row.nicotine_strength ?? undefined,
      ageRestricted: row.age_restricted === 1,
      rating: ratingsBy.get(row.id),
      faqs: faqsBy.get(row.id),
      relatedSlugs: relatedBy.get(row.id),
      keywords: row.keywords ?? undefined,
    };
    return item;
  });
}

/* ------------------------------- categories ------------------------------ */

export async function listCategories(): Promise<CatalogCategory[]> {
  // One row per category + a COUNT subquery — served from the isolate cache
  // across requests; invalidated by the admin category/brand/product writes.
  return cached("catalog:categories", CACHE_TTL.taxonomy, async () => {
  const db = await getDb();
  const rows = await db.all<{
    id: string;
    slug: string;
    name: string;
    description: string;
    long_description: string | null;
    image_url: string | null;
    accent: string;
    featured: number;
    item_count: number;
  }>(
    `SELECT c.*, m.url AS image_url,
            (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS item_count
     FROM categories c LEFT JOIN media_assets m ON m.id = c.image_media_id
     ORDER BY c.position, c.name`
  ).catch((error) => {
    // Never abort the render — a transient D1 blip or a pending remote
    // migration degrades to "no categories listed" instead of a 500 (same
    // degraded-read rule as hydrate()). The /collections index and every
    // listing/card surface depends on this read staying resilient.
    console.error("[catalog] categories query failed — degrading to empty list", error);
    return [];
  });
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    longDescription: row.long_description ?? undefined,
    image: row.image_url ?? undefined,
    itemCount: row.item_count,
    featured: row.featured === 1,
    accent: row.accent as CatalogCategory["accent"],
  }));
  });
}

export async function getCategory(slug: string): Promise<CatalogCategory | null> {
  const categories = await listCategories();
  return categories.find((c) => c.slug === slug) ?? null;
}

/* --------------------------------- brands -------------------------------- */

export async function listBrands(): Promise<Brand[]> {
  return cached("catalog:brands", CACHE_TTL.taxonomy, async () => {
  const db = await getDb();
  const rows = await db.all<{
    id: string;
    slug: string;
    name: string;
    tagline: string;
    blurb: string;
    description: string;
    origin: string | null;
    established: string | null;
    accent: string;
    featured: number;
    logo_url: string | null;
  }>(
    // LEFT JOIN media_assets on logo_media_id — the admin (or seed) points
    // logo_media_id at a media row and its public URL flows straight to the
    // storefront tiles; a brand without a logo falls back to its wordmark.
    `SELECT b.*, m.url AS logo_url
     FROM brands b
     LEFT JOIN media_assets m ON m.id = b.logo_media_id AND m.deleted_at IS NULL
     ORDER BY b.position, b.name`
  ).catch((error) => {
    // Same degraded-read rule as listCategories/hydrate — a transient D1
    // error or missing media_assets table degrades to "no brands listed",
    // never a 500. Brand tiles fall back to their wordmark client-side.
    console.error("[catalog] brands query failed — degrading to empty list", error);
    return [];
  });
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    blurb: row.blurb,
    description: row.description,
    origin: row.origin ?? "",
    established: row.established ?? "",
    accent: row.accent as Brand["accent"],
    logo: row.logo_url ?? null,
    featured: row.featured === 1,
  }));
  });
}

export async function getBrand(slug: string): Promise<Brand | null> {
  const brands = await listBrands();
  return brands.find((b) => b.slug === slug) ?? null;
}

export async function brandItemCounts(): Promise<Record<string, number>> {
  return cached("catalog:brand-counts", CACHE_TTL.taxonomy, async () => {
  const db = await getDb();
  // Published-only: these counts surface on customer surfaces (brand page
  // titles/metadata), so drafts must not inflate them.
  const rows = await db.all<{ slug: string; count: number }>(
    `SELECT b.slug, COUNT(p.id) AS count FROM brands b
     LEFT JOIN products p ON p.brand_id = b.id AND p.published_at IS NOT NULL
     GROUP BY b.id ORDER BY b.position`
  ).catch((error) => {
    console.error("[catalog] brand counts query failed — degrading to empty map", error);
    return [] as Array<{ slug: string; count: number }>;
  });
  return Object.fromEntries(rows.map((r) => [r.slug, r.count]));
  });
}

/**
 * Published product count — ONE cached COUNT query. Replaces the former
 * full-catalog hydration (products + 5 child queries + JSON parsing) that
 * pages ran just to render "N products" in a sentence (collections index,
 * about page). CPU/memory on Workers drops from O(catalog) to O(1).
 */
export async function publishedProductCount(): Promise<number> {
  return cached("catalog:published-count", CACHE_TTL.taxonomy, async () => {
    const db = await getDb();
    const row = await db.get<{ count: number }>(
      `SELECT COUNT(*) AS count FROM products WHERE published_at IS NOT NULL`
    ).catch((error) => {
      console.error("[catalog] published product count failed — degrading to 0", error);
      return null;
    });
    return row?.count ?? 0;
  });
}

/**
 * Published products flagged as new arrivals — the homepage "New Arrivals"
 * banner reports the honest store-wide count, not the count that happens
 * to ride along in the newest list page (which sorts by publish date, so
 * flagged items can sit outside the first 8 rows).
 */
export async function newProductCount(): Promise<number> {
  return cached("catalog:new-count", CACHE_TTL.catalogList, async () => {
    const db = await getDb();
    const row = await db.get<{ count: number }>(
      `SELECT COUNT(*) AS count FROM products
       WHERE published_at IS NOT NULL AND is_new = 1`
    ).catch((error) => {
      console.error("[catalog] new product count failed — degrading to 0", error);
      return null;
    });
    return row?.count ?? 0;
  });
}

/**
 * Facet counts WITHIN one origin line — which collections/brands hold at
 * least one product on this line. Two GROUP BY COUNT queries (cached 60s),
 * replacing the former full-catalog hydrate + JS grouping. The origin
 * filter mirrors listProducts exactly (product-level origin OR per-origin
 * variant labels), so chip counts always agree with the shelf.
 */
export async function originFacetCounts(
  originLine: string
): Promise<{
  collections: Array<{ slug: string; count: number }>;
  brands: Array<{ slug: string; count: number }>;
}> {
  return cached(`catalog:origin-facets:${originLine}`, CACHE_TTL.taxonomy, async () => {
    const db = await getDb();
    const originWhere = `(p.origin = ? OR EXISTS (
         SELECT 1 FROM product_variants pv
         WHERE pv.product_id = p.id AND pv.type = 'origin'
           AND (LOWER(pv.label) = LOWER(?) OR pv.label LIKE '%' || ? || '%')
       ))`;
    const params = [originLine, originLine, originLine];
    const [collectionRows, brandRows] = await Promise.all([
      db
        .all<{ slug: string; count: number }>(
          `SELECT c.slug, COUNT(*) AS count FROM products p
           JOIN categories c ON c.id = p.category_id
           WHERE p.published_at IS NOT NULL AND ${originWhere}
           GROUP BY c.id ORDER BY count DESC`,
          params
        )
        .catch(() => [] as Array<{ slug: string; count: number }>),
      db
        .all<{ slug: string; count: number }>(
          `SELECT b.slug, COUNT(*) AS count FROM products p
           JOIN brands b ON b.id = p.brand_id
           WHERE p.published_at IS NOT NULL AND ${originWhere}
           GROUP BY b.id ORDER BY count DESC`,
          params
        )
        .catch(() => [] as Array<{ slug: string; count: number }>),
    ]);
    return { collections: collectionRows, brands: brandRows };
  });
}

/**
 * Published product count PER ORIGIN LINE — the homepage "Discover Our
 * Origins" cards show a live "N products" figure per sourcing line, so the
 * numbers must come from the catalog, not from static copy. The origin
 * match mirrors originFacetCounts/listProducts exactly (product-level
 * `origin` column OR per-origin variant labels resolved loosely), so the
 * card count always agrees with the shelf the card links to.
 * One cached wrapper over seven bounded COUNT queries (one per line).
 */
export async function originProductCounts(): Promise<Record<string, number>> {
  return cached("catalog:origin-product-counts", CACHE_TTL.taxonomy, async () => {
    const db = await getDb();
    const counts = await Promise.all(
      ORIGIN_LINES.map(async (line) => {
        const originWhere = `(p.origin = ? OR EXISTS (
          SELECT 1 FROM product_variants pv
          WHERE pv.product_id = p.id AND pv.type = 'origin'
            AND (LOWER(pv.label) = LOWER(?) OR pv.label LIKE '%' || ? || '%')
        ))`;
        const row = await db
          .get<{ count: number }>(
            `SELECT COUNT(*) AS count FROM products p
             WHERE p.published_at IS NOT NULL AND ${originWhere}`,
            [line.dbValue, line.dbValue, line.dbValue]
          )
          .catch(() => ({ count: 0 }));
        return [line.slug, row?.count ?? 0] as const;
      })
    );
    return Object.fromEntries(counts);
  });
}

/**
 * FLAVOUR FAMILIES — the homepage "Explore Flavors" chips.
 *
 * TEREA flavour identity lives in the product NAMES the admin authors
 * ("TEREA Amber", "TEREA Black Menthol", "TEREA Purple Wave"…), so the
 * chip list is derived live from published stick names — add a "TEREA
 * Green" listing and a Green chip appears; rename one and the shelf
 * updates on the next cache cycle. ONLY names carrying a word from the
 * curated FLAVOUR_VOCAB produce a chip (see the note above the vocab) —
 * devices, other stocked brands and plain colour descriptors never land
 * on the flavour shelf, no matter how the admin names the catalog.
 * Swatches are PRESENTATIONAL only — flavour-identity colours keyed by
 * family with a brand fallback, the same way variant swatches render.
 */
export interface FlavourFamily {
  label: string;
  count: number;
  swatch: string;
}

const FLAVOUR_SWATCHES: Record<string, string> = {
  Menthol: "#17795e",
  Mint: "#2e9e6b",
  Purple: "#7c5cbf",
  Amber: "#b47a3a",
  Bronze: "#8a6a4f",
  Sienna: "#a2543a",
  Silver: "#9aa7b1",
  Turquoise: "#2aa6a0",
  Yellow: "#d4a836",
  Pearl: "#dfc9a2",
  Regular: "#6b4f3f",
  Yugen: "#4a3f63",
};

/**
 * The REAL TEREA flavour vocabulary — the only words that may become a
 * flavour chip. Deriving families from the first word of every product
 * name leaks on admin-authored catalogs: devices ("IQOS ILUMA i One" →
 * "IQOS"), other stocked brands ("HEETS Amber" → "HEETS") and plain
 * colour/descriptor words all used to land on the homepage flavour shelf
 * alongside genuine flavours. With the vocabulary, a product name counts
 * toward a family ONLY when it contains one of these aliases; everything
 * else (devices, brands, accessories, colour descriptors like "Black" or
 * "Terra") is silently skipped. Longer aliases are checked first, so
 * "Black Menthol" and "Smooth Regular" match their specific family before
 * the generic "menthol"/"regular" aliases.
 */
const FLAVOUR_VOCAB: ReadonlyArray<{ family: string; aliases: string[] }> = [
  { family: "Regular", aliases: ["smooth regular", "balanced regular", "rich regular", "regular"] },
  { family: "Menthol", aliases: ["black menthol", "green menthol", "menthol"] },
  { family: "Purple", aliases: ["purple wave", "purple menthol", "purple"] },
  { family: "Pearl", aliases: ["pearl"] },
  { family: "Turquoise", aliases: ["turquoise"] },
  { family: "Sienna", aliases: ["sienna"] },
  { family: "Bronze", aliases: ["bronze"] },
  { family: "Silver", aliases: ["silver"] },
  { family: "Amber", aliases: ["amber"] },
  { family: "Yellow", aliases: ["yellow"] },
  { family: "Mint", aliases: ["mint"] },
  { family: "Yugen", aliases: ["yugen"] },
];

const FLAVOUR_ALIAS_PATTERNS: ReadonlyArray<{ family: string; alias: string }> =
  FLAVOUR_VOCAB.flatMap((entry) =>
    entry.aliases.map((alias) => ({ family: entry.family, alias }))
  ).sort((a, b) => b.alias.length - a.alias.length);

export async function listFlavourFamilies(): Promise<FlavourFamily[]> {
  return cached("catalog:flavour-families", CACHE_TTL.taxonomy, async () => {
    const db = await getDb();
    const rows = await db
      .all<{ name: string }>(
        `SELECT p.name FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.published_at IS NOT NULL AND c.slug = 'terea-sticks'
         ORDER BY p.name`
      )
      .catch((error) => {
        // Never swallow silently — a transient D1 hiccup used to render as
        // an "empty catalog" placeholder with no trace in the logs.
        console.error("[catalog] flavour families query failed", error);
        return [] as Array<{ name: string }>;
      });

    // Fallback for admin-authored catalogs: the shelf families derive from
    // the TEREA-sticks category, but a renamed/added category must not
    // blank the section — fall back to every published product and let the
    // vocabulary matching do the filtering (devices, accessories and other
    // brands never match a flavour alias, so they drop out naturally).
    let source = rows;
    if (source.length === 0) {
      source = await db
        .all<{ name: string }>(
          `SELECT name FROM products
           WHERE published_at IS NOT NULL
           ORDER BY name`
        )
        .catch((error) => {
          console.error("[catalog] flavour families fallback query failed", error);
          return [] as Array<{ name: string }>;
        });
    }

    // Vocabulary match — longest alias first, first hit wins ("Black
    // Menthol" → Menthol before the generic "menthol" alias; "Smooth
    // Regular" → Regular before the generic "regular" alias). Names with
    // no alias hit are NOT flavours and are skipped entirely.
    const familyFor = (name: string): string | undefined => {
      const haystack = name.toLowerCase();
      for (const pattern of FLAVOUR_ALIAS_PATTERNS) {
        if (haystack.includes(pattern.alias)) return pattern.family;
      }
      return undefined;
    };

    const counts = new Map<string, number>();
    for (const row of source) {
      const family = familyFor(row.name);
      if (!family) continue;
      counts.set(family, (counts.get(family) ?? 0) + 1);
    }

    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([label, count]) => ({
        label,
        count,
        swatch: FLAVOUR_SWATCHES[label] ?? "#17598c",
      }));
  });
}

/* -------------------------------- products ------------------------------- */

const SELECT_PRODUCT = `
  SELECT p.*, b.name AS brand_name, c.slug AS category_slug,
         (
           SELECT COALESCE(SUM(iv.qty_on_hand - iv.qty_reserved), 0)
           FROM inventory iv WHERE iv.product_id = p.id
         ) AS available_qty,
         (SELECT COUNT(*) FROM product_variants pv
           WHERE pv.product_id = p.id AND pv.available = 0) AS variant_unavailable
  FROM products p
  JOIN brands b ON b.id = p.brand_id
  JOIN categories c ON c.id = p.category_id
`;

const SORT_SQL: Record<SortKey, string> = {
  featured: `p.is_featured DESC, p.published_at DESC, p.name ASC`,
  "price-asc": `p.price_cents ASC, p.name ASC`,
  "price-desc": `p.price_cents DESC, p.name ASC`,
  newest: `p.published_at DESC, p.name ASC`,
  "name-asc": `p.name COLLATE NOCASE ASC`,
  "name-desc": `p.name COLLATE NOCASE DESC`,
};

export interface CatalogQueryInput {
  categorySlug?: string;
  brandSlug?: string;
  query?: string;
  sort?: SortKey;
  availability?: CatalogItem["availability"] | "all";
  /** Exact product `origin` column value (see src/lib/catalog-origin.ts). */
  originLine?: string;
  page?: number;
  pageSize?: number;
}

export async function listProducts(query: CatalogQueryInput = {}): Promise<Paginated<CatalogItem>> {
  const db = await getDb();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, query.pageSize ?? 9));
  const sortKey: SortKey = query.sort && query.sort in SORT_SQL ? query.sort : "featured";

  // Cache key mirrors the full filter set — availability derives from live
  // inventory, hence the short list TTL.
  const cacheKey = [
    "catalog:list",
    query.categorySlug ?? "-",
    query.brandSlug ?? "-",
    query.originLine ?? "-",
    (query.query ?? "").trim().toLowerCase(),
    query.availability ?? "-",
    sortKey,
    page,
    pageSize,
  ].join("|");

  return cached(cacheKey, CACHE_TTL.catalogList, async () => {
  const baseWhere: string[] = [`p.published_at IS NOT NULL`];
  const baseParams: unknown[] = [];

  if (query.categorySlug) {
    baseWhere.push(`c.slug = ?`);
    baseParams.push(query.categorySlug);
  }
  if (query.brandSlug) {
    baseWhere.push(`b.slug = ?`);
    baseParams.push(query.brandSlug);
  }
  if (query.originLine) {
    // Origin is a FACET over both origin sources: the product-level
    // sourcing line (products.origin) AND per-origin variant labels —
    // multi-origin listings (Japan + Italy variants) must surface under
    // every line they stock. Variant labels resolve loosely (exact or
    // contained) so authored labels like "Japan (Domestic)" still match.
    baseWhere.push(
      `(p.origin = ? OR EXISTS (
         SELECT 1 FROM product_variants pv
         WHERE pv.product_id = p.id AND pv.type = 'origin'
           AND (LOWER(pv.label) = LOWER(?) OR pv.label LIKE '%' || ? || '%')
       ))`
    );
    baseParams.push(query.originLine, query.originLine, query.originLine);
  }
  if (query.availability && query.availability !== "all") {
    const STOCK = `(SELECT COALESCE(SUM(iv.qty_on_hand - iv.qty_reserved), 0)
                    FROM inventory iv WHERE iv.product_id = p.id)`;
    if (query.availability === "in_stock") {
      baseWhere.push(`p.editorial_availability IS NULL AND ${STOCK} > p.low_stock_threshold`);
    } else if (query.availability === "low_stock") {
      baseWhere.push(
        `p.editorial_availability IS NULL AND ${STOCK} > 0 AND ${STOCK} <= p.low_stock_threshold`
      );
    } else if (query.availability === "out_of_stock") {
      baseWhere.push(`p.editorial_availability IS NULL AND ${STOCK} <= 0`);
    } else if (query.availability === "unavailable") {
      baseWhere.push(`p.editorial_availability = 'unavailable'`);
    }
  }

  const rawQuery = query.query?.trim() ?? "";

  // ---- search filters -------------------------------------------------
  // Three modes: "fts" (the normal path — external-content FTS5 MATCH),
  // "like" (fallback — the FTS tokenizer splits hyphenated codes and
  // mixed-alphanumeric strings like "ILUMA-i" or SKU fragments badly, so
  // an empty FTS result retries with a plain substring scan across every
  // searchable column INCLUDING variant labels), and "none" (browsing).
  type SearchMode = "fts" | "like" | "none";
  let mode: SearchMode = rawQuery ? "fts" : "none";

  /** FTS ids fragment — works for both COUNT and the plain SELECT. */
  const ftsIdsWhere = `p.id IN (
       SELECT c.product_id FROM product_fts_idx f
       JOIN product_fts c ON c.rowid = f.rowid
       WHERE product_fts_idx MATCH ?
     )`;
  /** Direct MATCH fragment — REQUIRED for the relevance SELECT: bm25()
   *  binds to a MATCH constraint in the SAME query, not one nested in a
   *  subquery (a nested MATCH makes bm25() return 0 for every row and the
   *  ranking silently degenerates to its tie-break). */
  const ftsMatchWhere = `product_fts_idx MATCH ?`;

  /** LIKE fallback fragment + params, built together to stay in sync. */
  const buildLikeSearch = (input: string): { sql: string; params: unknown[] } => {
    const whole = `%${input}%`;
    const mainCols = [
      "p.name",
      "p.tagline",
      "p.description",
      "p.keywords",
      "p.model",
      "p.origin",
      "p.sku",
      "b.name",
      "c.name",
    ];
    const parts: string[] = [];
    const params: unknown[] = [];
    parts.push(
      `(${mainCols.map((c) => `${c} LIKE ?`).join(" OR ")}
       OR EXISTS (SELECT 1 FROM product_variants pv
                  WHERE pv.product_id = p.id AND pv.label LIKE ?))`
    );
    params.push(...mainCols.map(() => whole), whole);
    // Multi-word queries: per-token hits on the high-signal columns, so
    // "japan menthol" still matches "TEREA Black Menthol" (Japan line).
    const tokens = input
      .split(/\s+/)
      .filter((t) => t.length >= 3)
      .slice(0, 6);
    if (tokens.length > 0) {
      const tokenCols = ["p.name", "p.tagline", "p.keywords", "p.origin", "p.model"];
      parts.push(
        tokens
          .map(
            () =>
              `(${tokenCols.map((c) => `${c} LIKE ?`).join(" OR ")}
               OR EXISTS (SELECT 1 FROM product_variants pv
                          WHERE pv.product_id = p.id AND pv.label LIKE ?))`
          )
          .join(" OR ")
      );
      for (const token of tokens) {
        params.push(...tokenCols.map(() => `%${token}%`), `%${token}%`);
      }
    }
    return { sql: `(${parts.join(" OR ")})`, params };
  };

  const buildFilter = (
    searchMode: SearchMode,
    /** fts mode: direct `product_fts_idx MATCH ?` instead of the IN-subquery. */
    directMatch = false
  ): { whereSql: string; params: unknown[] } => {
    const where = [...baseWhere];
    const params = [...baseParams];
    if (searchMode === "fts") {
      where.push(directMatch ? ftsMatchWhere : ftsIdsWhere);
      params.push(ftsQuery(rawQuery));
    } else if (searchMode === "like") {
      const like = buildLikeSearch(rawQuery);
      where.push(like.sql);
      params.push(...like.params);
    }
    return { whereSql: where.join(" AND "), params };
  };

  // Resolve the effective mode: probe FTS first, fall back to LIKE when it
  // matches nothing. (The probe doubles as the COUNT for the fts path.)
  // PROBE GUARD: an FTS failure (pending remote migration → missing
  // product_fts table, transient D1 error) must switch to the LIKE path,
  // never abort the render — same degraded-read rule as hydrate().
  let total = 0;
  let ftsHealthy = true;
  if (mode === "fts") {
    try {
      const probe = buildFilter("fts");
      const row = await db.get<{ count: number }>(
        `SELECT COUNT(*) AS count FROM products p
       JOIN brands b ON b.id = p.brand_id
       JOIN categories c ON c.id = p.category_id
       WHERE ${probe.whereSql}`,
        probe.params
      );
      total = row?.count ?? 0;
    } catch (error) {
      ftsHealthy = false;
      mode = "like"; // skip the FTS fragments entirely for this request
      console.error(
        "[catalog] FTS probe failed — falling back to LIKE scan:",
        error instanceof Error ? error.message : error
      );
    }
    if (total === 0) mode = "like";
  }

  const filter = buildFilter(mode);
  if (mode !== "fts") {
    const row = await db.get<{ count: number }>(
      `SELECT COUNT(*) AS count FROM products p
       JOIN brands b ON b.id = p.brand_id
       JOIN categories c ON c.id = p.category_id
       WHERE ${filter.whereSql}`,
      filter.params
    ).catch((error) => {
      console.error("[catalog] listing COUNT failed — degrading total to 0", error);
      return null;
    });
    total = row?.count ?? 0;
  }

  // RELEVANCE RANKING — the search page's default "featured" sort becomes
  // bm25-ordered: name hits outrank keyword hits, keyword hits outrank
  // tagline/description hits. Any explicit sort (price, newest, name) keeps
  // its own ordering; the FTS filter still decides WHAT matches.
  // RELEVANCE GUARD: the bm25 SELECT joins the FTS tables directly, so a
  // pending remote migration (missing product_fts) would throw here — fall
  // back to the plain SELECT instead of failing the search render.
  const relevance = mode !== "none" && sortKey === "featured" && ftsHealthy;

  const rows = relevance
    ? await db
        .all<ProductRow>(
          `SELECT p.*, b.name AS brand_name, c.slug AS category_slug,
           (
             SELECT COALESCE(SUM(iv.qty_on_hand - iv.qty_reserved), 0)
             FROM inventory iv WHERE iv.product_id = p.id
           ) AS available_qty,
           (SELECT COUNT(*) FROM product_variants pv
             WHERE pv.product_id = p.id AND pv.available = 0) AS variant_unavailable,
           bm25(product_fts_idx, 10.0, 4.0, 4.0, 1.0, 8.0) AS search_rank
         FROM products p
         JOIN brands b ON b.id = p.brand_id
         JOIN categories c ON c.id = p.category_id
         JOIN product_fts cfts ON cfts.product_id = p.id
         JOIN product_fts_idx ON product_fts_idx.rowid = cfts.rowid
         WHERE ${buildFilter(mode, true).whereSql}
         ORDER BY search_rank ASC, p.is_featured DESC, p.published_at DESC, p.name ASC
         LIMIT ? OFFSET ?`,
          [...buildFilter(mode, true).params, pageSize, (page - 1) * pageSize]
        )
        .catch(async (error: unknown) => {
          console.error(
            "[catalog] bm25 relevance SELECT failed — falling back to plain listing:",
            error instanceof Error ? error.message : error
          );
          return db.all<ProductRow>(
            `${SELECT_PRODUCT} WHERE ${filter.whereSql} ORDER BY ${SORT_SQL[sortKey]} LIMIT ? OFFSET ?`,
            [...filter.params, pageSize, (page - 1) * pageSize]
          );
        })
    : await db
        .all<ProductRow>(
          `${SELECT_PRODUCT} WHERE ${filter.whereSql} ORDER BY ${SORT_SQL[sortKey]} LIMIT ? OFFSET ?`,
          [...filter.params, pageSize, (page - 1) * pageSize]
        )
        .catch((error) => {
          console.error("[catalog] listing SELECT failed — degrading to empty shelf", error);
          return [] as ProductRow[];
        });

  const items = await hydrate(rows);
  return {
    items,
    total,
    page,
    pageSize,
    hasMore: page * pageSize < total,
  };
  });
}

export async function getProduct(slug: string): Promise<CatalogItem | null> {
  return cached(`catalog:product:${slug}`, CACHE_TTL.product, async () => {
    const db = await getDb();
    // Drafts (published_at IS NULL) are console-only — never resolve for the
    // public catalog, carts or checkout.
    const row = await db.get<ProductRow>(`${SELECT_PRODUCT} WHERE p.slug = ? AND p.published_at IS NOT NULL`, [slug]).catch((error) => {
      console.error(`[catalog] product lookup failed for slug "${slug}" — degrading to not-found`, error);
      return null;
    });
    if (!row) return null;
    const [item] = await hydrate([row]);
    return item ?? null;
  });
}

/**
 * The whole published catalog in ONE products query + ONE hydrate fan-out.
 * Replaces the old page-by-page drain (pageSize 48 loop = 7 round trips per
 * page, serial) for server components that need everything (homepage,
 * sitemap-adjacent views). Bounded at 500 items as a safety net.
 */
export async function listAllPublishedProducts(limit = 500): Promise<CatalogItem[]> {
  return cached(`catalog:all:${limit}`, CACHE_TTL.catalogList, async () => {
    const db = await getDb();
    const rows = await db.all<ProductRow>(
      `${SELECT_PRODUCT} WHERE p.published_at IS NOT NULL
       ORDER BY p.is_featured DESC, p.published_at DESC, p.name ASC
       LIMIT ?`,
      [limit]
    ).catch((error) => {
      console.error("[catalog] all-published listing failed — degrading to empty list", error);
      return [] as ProductRow[];
    });
    return hydrate(rows);
  });
}

export async function getRelatedProducts(slug: string): Promise<CatalogItem[]> {
  const item = await getProduct(slug);
  if (!item?.relatedSlugs?.length) return [];
  return getProductsBySlugs(item.relatedSlugs);
}

export async function getProductsBySlugs(slugs: string[]): Promise<CatalogItem[]> {
  if (slugs.length === 0) return [];
  const unique = [...new Set(slugs)];

  // HYBRID READ: take whatever the isolate already has warm (per-slug
  // entries shared with the PDP render — a warm isolate answers the whole
  // cart/related lookup with ZERO D1 traffic), then batch-load only the
  // remainder. This beats both extremes:
  //   • per-slug getProduct() on a cold isolate would fan out 6 queries
  //     × N slugs (worst exactly when the Worker is most fragile);
  //   • the old always-uncached path re-ran the IN query + 5-query hydrate
  //     on EVERY request even when every slug was already resident.
  const results = new Map<string, CatalogItem>();
  const missing: string[] = [];
  for (const slug of unique) {
    const warm = cacheGet<CatalogItem>(`catalog:product:${slug}`);
    if (warm !== undefined) results.set(slug, warm);
    else missing.push(slug);
  }

  if (missing.length > 0) {
    const db = await getDb();
    // Chunked IN lists — D1 caps one statement at 100 bound parameters, and a
    // large cart can exceed that.
    for (let i = 0; i < missing.length; i += 90) {
      const chunk = missing.slice(i, i + 90);
      const placeholders = chunk.map(() => "?").join(",");
      const rows = await db.all<ProductRow>(
        `${SELECT_PRODUCT} WHERE p.slug IN (${placeholders}) AND p.published_at IS NOT NULL`,
        chunk
      );
      const hydrated = await hydrate(rows);
      for (const item of hydrated) {
        results.set(item.slug, item);
        // Seed the per-slug entries the PDP path reads — the next request
        // (and the PDP itself) finds them warm without touching D1.
        cacheSet(`catalog:product:${item.slug}`, item, CACHE_TTL.product);
      }
    }
  }

  const order = new Map(slugs.map((s, i) => [s, i]));
  return [...results.values()].sort((a, b) => (order.get(a.slug) ?? 0) - (order.get(b.slug) ?? 0));
}

export async function getProductsByIds(ids: string[]): Promise<CatalogItem[]> {
  if (ids.length === 0) return [];
  const db = await getDb();
  const items: CatalogItem[] = [];
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const placeholders = chunk.map(() => "?").join(",");
    // Published-only: this path serves customer surfaces (saved items). A
    // draft product id must not render through it, and an id that has since
    // been unpublished drops out of the list instead of leaking.
    const rows = await db.all<ProductRow>(
      `${SELECT_PRODUCT} WHERE p.id IN (${placeholders}) AND p.published_at IS NOT NULL`,
      chunk
    );
    items.push(...(await hydrate(rows)));
  }
  const order = new Map(ids.map((s, i) => [s, i]));
  return items.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

/** Lightweight existence check for customer-surface inserts (saved items). */
export async function findPublishedProductRef(productId: string): Promise<{ id: string } | null> {
  const db = await getDb();
  return db.get<{ id: string }>(
    `SELECT p.id FROM products p WHERE p.id = ? AND p.published_at IS NOT NULL`,
    [productId]
  );
}

/** FTS query builder: quote each term so user input cannot inject FTS syntax. */
function ftsQuery(input: string): string {
  const terms = input
    .split(/\s+/)
    .map((t) => t.replace(/["'()*:^]/g, "").trim())
    .filter(Boolean)
    .slice(0, 6);
  if (terms.length === 0) return '""';
  return terms.map((t) => `"${t}"*`).join(" AND ");
}

export async function searchProducts(
  query: string,
  pageSize = 24
): Promise<Paginated<CatalogItem>> {
  return listProducts({ query, pageSize, page: 1, sort: "featured" });
}

export interface Suggestion {
  slug: string;
  name: string;
  brand: string;
  category: string;
}

export async function suggestProducts(partial: string, limit = 6): Promise<Suggestion[]> {
  const trimmed = partial.trim();
  if (!trimmed) return [];
  // One lightweight FTS query — the previous path ran the full paginated
  // pipeline (COUNT + page + 5 hydration queries = 7 round trips) to return
  // 6 names for the highest-QPS public endpoint. bm25 ordering (name-weighted)
  // puts the closest title match first instead of alphabetical order.
  // GUARD: on an FTS failure (pending remote migration / transient D1 error)
  // fall back to a plain prefix scan — suggestions are a nice-to-have and
  // must never surface as a failed request (the search page treats suggest
  // failures as a broken combobox otherwise).
  const db = await getDb();
  try {
    return await db.all<Suggestion>(
      `SELECT p.slug, p.name, b.name AS brand, c.slug AS category
     FROM product_fts_idx
     JOIN product_fts ON product_fts.rowid = product_fts_idx.rowid
     JOIN products p ON p.id = product_fts.product_id
     JOIN brands b ON b.id = p.brand_id
     JOIN categories c ON c.id = p.category_id
     WHERE product_fts_idx MATCH ? AND p.published_at IS NOT NULL
     ORDER BY bm25(product_fts_idx, 10.0, 4.0, 4.0, 1.0, 8.0) ASC,
              p.is_featured DESC, p.name ASC
     LIMIT ?`,
      [ftsQuery(trimmed), limit]
    );
  } catch (error) {
    console.error(
      "[catalog] FTS suggest failed — falling back to LIKE scan:",
      error instanceof Error ? error.message : error
    );
    const like = `%${trimmed.replace(/[%_]/g, "")}%`;
    return db.all<Suggestion>(
      `SELECT p.slug, p.name, b.name AS brand, c.slug AS category
       FROM products p
       JOIN brands b ON b.id = p.brand_id
       JOIN categories c ON c.id = p.category_id
       WHERE p.published_at IS NOT NULL
         AND (p.name LIKE ? OR p.keywords LIKE ? OR b.name LIKE ?)
       ORDER BY p.is_featured DESC, p.name ASC
       LIMIT ?`,
      [like, like, like, limit]
    );
  }
}

export async function allProductSlugs(): Promise<Array<{ slug: string; updated_at: string }>> {
  return cached("catalog:slugs", CACHE_TTL.product, async () => {
    const db = await getDb();
    return db.all<{ slug: string; updated_at: string }>(
      `SELECT slug, updated_at FROM products WHERE published_at IS NOT NULL`
    );
  });
}

export async function catalogCounts(): Promise<{ products: number; brands: number; categories: number }> {
  const db = await getDb();
  const row = await db.get<{ products: number; brands: number; categories: number }>(
    `SELECT
       (SELECT COUNT(*) FROM products) AS products,
       (SELECT COUNT(*) FROM brands) AS brands,
       (SELECT COUNT(*) FROM categories) AS categories`
  );
  return {
    products: row?.products ?? 0,
    brands: row?.brands ?? 0,
    categories: row?.categories ?? 0,
  };
}

/* ========================================================================== */
/*                             ADMIN — catalog                                */
/*                                                                            */
/* Console-facing reads/writes. Money stays in fils end-to-end; the admin UI  */
/* converts at the boundary. Variants are UPDATE-ONLY (carts reference their  */
/* ids); images/specs/documents are replace-all.                              */
/* ========================================================================== */

/* ------------------------------ shared helpers ---------------------------- */

/** Slugify: lowercase, alnum runs → hyphens, trimmed, capped at 80 chars. */
function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || "item";
}

/** First free `base`, `base-2`, `base-3`… slug in a table (optionally excluding one row). */
async function uniqueSlug(
  table: "products" | "brands" | "categories",
  base: string,
  excludeId?: string
): Promise<string> {
  const db = await getDb();
  let candidate = base;
  for (let i = 2; i < 500; i++) {
    const row = excludeId
      ? await db.get<{ one: number }>(`SELECT 1 AS one FROM ${table} WHERE slug = ? AND id != ?`, [candidate, excludeId])
      : await db.get<{ one: number }>(`SELECT 1 AS one FROM ${table} WHERE slug = ?`, [candidate]);
    if (!row) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Shared failure shape so routes map cleanly onto HTTP statuses. */
export type AdminFailure = { code: "not_found" | "conflict" | "validation"; message: string };
export type AdminResult<T> = { ok: true; data: T } | { ok: false; failure: AdminFailure };

function failure<T>(code: AdminFailure["code"], message: string): AdminResult<T> {
  return { ok: false, failure: { code, message } };
}

function isForeignKeyError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /foreign key/i.test(message);
}

/* ------------------------------- list products ---------------------------- */

export interface AdminProductQuery {
  q?: string;
  categoryId?: string;
  brandId?: string;
  status?: "all" | "published" | "draft";
  page?: number;
  pageSize?: number;
}

interface AdminProductListRow {
  id: string;
  slug: string;
  name: string;
  sku: string;
  brand_id: string;
  brand_name: string | null;
  category_id: string;
  category_name: string | null;
  origin: string | null;
  price_cents: number;
  compare_at_cents: number | null;
  published_at: string | null;
  is_featured: number;
  is_new: number;
  editorial_availability: string | null;
  low_stock_threshold: number;
  qty_on_hand: number | null;
  version: number;
  updated_at: string;
}

const ADMIN_PRODUCT_SELECT = `
  SELECT p.id, p.slug, p.name, p.sku,
         p.brand_id, b.name AS brand_name,
         p.category_id, c.name AS category_name,
         p.origin,
         p.price_cents, p.compare_at_cents, p.published_at,
         p.is_featured, p.is_new, p.editorial_availability,
         p.low_stock_threshold, p.version, p.updated_at,
         COALESCE(inv.qty_on_hand, 0) AS qty_on_hand
  FROM products p
  LEFT JOIN brands b ON b.id = p.brand_id
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN inventory inv ON inv.product_id = p.id AND inv.variant_id = ''
`;

function availabilityFrom(row: { editorial_availability: string | null; low_stock_threshold: number; qty_on_hand: number | null }): Availability {
  if (row.editorial_availability === "unavailable") return "unavailable";
  const qty = row.qty_on_hand ?? 0;
  if (qty <= 0) return "out_of_stock";
  if (qty <= row.low_stock_threshold) return "low_stock";
  return "in_stock";
}

function toSummary(row: AdminProductListRow): AdminProductSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    sku: row.sku,
    brandId: row.brand_id,
    brandName: row.brand_name ?? "",
    categoryId: row.category_id,
    categoryName: row.category_name ?? "",
    origin: row.origin ?? null,
    priceCents: row.price_cents,
    compareAtCents: row.compare_at_cents,
    published: row.published_at !== null,
    publishedAt: row.published_at,
    featured: row.is_featured === 1,
    isNew: row.is_new === 1,
    availability: availabilityFrom(row),
    qtyOnHand: row.qty_on_hand ?? 0,
    version: row.version,
    updatedAt: row.updated_at,
  };
}

/** Admin product list — includes drafts; search/filter/paginate server-side. */
export async function adminListProducts(query: AdminProductQuery = {}): Promise<AdminProductListResult> {
  const db = await getDb();
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(96, Math.max(1, query.pageSize ?? 24));

  const where: string[] = [];
  const params: unknown[] = [];
  if (query.status === "published") where.push(`p.published_at IS NOT NULL`);
  else if (query.status === "draft") where.push(`p.published_at IS NULL`);
  if (query.categoryId) {
    where.push(`p.category_id = ?`);
    params.push(query.categoryId);
  }
  if (query.brandId) {
    where.push(`p.brand_id = ?`);
    params.push(query.brandId);
  }
  const q = query.q?.trim();
  if (q) {
    where.push(`(p.name LIKE ? OR p.sku LIKE ?)`);
    params.push(`%${q}%`, `%${q}%`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = await db.get<{ count: number }>(
    `SELECT COUNT(*) AS count FROM products p ${whereSql}`,
    params
  );
  const total = totalRow?.count ?? 0;

  const rows = await db.all<AdminProductListRow>(
    `${ADMIN_PRODUCT_SELECT} ${whereSql} ORDER BY p.updated_at DESC, p.name COLLATE NOCASE ASC LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize]
  );

  return { items: rows.map(toSummary), total, page, pageSize };
}

/* ------------------------------- get product ------------------------------ */

/** Full admin detail by id or slug — children hydrated for the editor. */
export async function adminGetProduct(idOrSlug: string): Promise<AdminProductDetail | null> {
  const db = await getDb();
  const row = await db.get<AdminProductListRow & {
    model: string | null;
    tagline: string;
    description: string;
    nicotine_strength: string | null;
    origin: string | null;
    age_restricted: number;
    keywords: string | null;
    warnings_json: string | null;
    conformity_json: string | null;
  }>(
    `SELECT p.id, p.slug, p.name, p.sku,
            p.brand_id, b.name AS brand_name,
            p.category_id, c.name AS category_name,
            p.price_cents, p.compare_at_cents, p.published_at,
            p.is_featured, p.is_new, p.editorial_availability,
            p.low_stock_threshold, p.version, p.updated_at,
            COALESCE(inv.qty_on_hand, 0) AS qty_on_hand,
            p.model, p.tagline, p.description, p.nicotine_strength, p.origin,
            p.age_restricted, p.keywords, p.warnings_json, p.conformity_json
     FROM products p
     LEFT JOIN brands b ON b.id = p.brand_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory inv ON inv.product_id = p.id AND inv.variant_id = ''
     WHERE p.id = ? OR p.slug = ?`,
    [idOrSlug, idOrSlug]
  );
  if (!row) return null;

  // Owner-curated rating — independent read so a pre-migration deployment
  // (missing product_ratings table) returns an unrated editor instead of a
  // 500 on the admin detail endpoint.
  let ratingRow: { rating_value: number; rating_count: number } | null = null;
  try {
    ratingRow = await db.get<{ rating_value: number; rating_count: number }>(
      `SELECT rating_value, rating_count FROM product_ratings WHERE product_id = ?`,
      [row.id]
    );
  } catch {
    ratingRow = null;
  }

  const [imageRows, variantRows, groupRows, documentRows, faqRows] = await Promise.all([
    db.all<{ id: string; media_asset_id: string; url: string; alt: string | null }>(
      `SELECT pi.id, pi.media_asset_id, m.url, pi.alt
       FROM product_images pi
       JOIN media_assets m ON m.id = pi.media_asset_id
       WHERE pi.product_id = ? ORDER BY pi.position`,
      [row.id]
    ),
    db.all<{ id: string; label: string; type: string; swatch: string | null; available: number; price_delta_cents: number; image_media_id: string | null; image_url: string | null }>(
      `SELECT pv.id, pv.label, pv.type, pv.swatch, pv.available, pv.price_delta_cents,
              pv.image_media_id, m.url AS image_url
       FROM product_variants pv
       LEFT JOIN media_assets m ON m.id = pv.image_media_id
       WHERE pv.product_id = ? ORDER BY pv.position`,
      [row.id]
    ),
    db.all<{ id: string; title: string; entry_id: string | null; label: string | null; value: string | null }>(
      `SELECT g.id, g.title, e.id AS entry_id, e.label, e.value
       FROM product_spec_groups g
       LEFT JOIN product_spec_entries e ON e.group_id = g.id
       WHERE g.product_id = ?
       ORDER BY g.position, e.position`,
      [row.id]
    ),
    db.all<{ id: string; title: string; type: string; href: string | null; note: string | null }>(
      `SELECT id, title, type, href, note FROM product_documents WHERE product_id = ? ORDER BY rowid`,
      [row.id]
    ),
    // Per-product FAQs — surfaced in the editor and mirrored to the
    // storefront FAQ accordion. The .catch keeps a pre-migration deployment
    // (missing product_faqs table) rendering an empty FAQ editor instead of
    // a 500 on the admin detail endpoint.
    db
      .all<{ question: string; answer: string }>(
        `SELECT question, answer FROM product_faqs WHERE product_id = ? ORDER BY position`,
        [row.id]
      )
      .catch((): Array<{ question: string; answer: string }> => []),
  ]);

  const images: AdminProductImage[] = imageRows.map((img) => ({
    id: img.id,
    mediaAssetId: img.media_asset_id,
    url: img.url,
    alt: img.alt,
  }));

  const variants: AdminProductVariant[] = variantRows.map((v) => ({
    id: v.id,
    label: v.label,
    type: v.type as AdminProductVariant["type"],
    swatch: v.swatch,
    available: v.available === 1,
    priceDeltaCents: v.price_delta_cents,
    imageMediaId: v.image_media_id,
    imageUrl: v.image_url,
  }));

  const groupsBy = new Map<string, AdminProductSpecGroup>();
  for (const g of groupRows) {
    let group = groupsBy.get(g.id);
    if (!group) {
      group = { id: g.id, title: g.title, entries: [] };
      groupsBy.set(g.id, group);
    }
    if (g.entry_id && g.label !== null && g.value !== null) {
      group.entries.push({ id: g.entry_id, label: g.label, value: g.value });
    }
  }

  return {
    ...toSummary(row),
    model: row.model,
    tagline: row.tagline,
    description: row.description,
    nicotineStrength: row.nicotine_strength,
    origin: row.origin,
    ageRestricted: row.age_restricted === 1,
    keywords: row.keywords,
    lowStockThreshold: row.low_stock_threshold,
    ratingValue: ratingRow === null ? null : Math.round(ratingRow.rating_value * 10) / 10,
    ratingCount: ratingRow?.rating_count ?? null,
    warnings: parseJsonArray<string>(row.warnings_json),
    conformity: parseJsonArray<ConformityInfo>(row.conformity_json),
    images,
    variants,
    specGroups: [...groupsBy.values()],
    documents: documentRows.map((d) => ({
      id: d.id,
      title: d.title,
      type: d.type as "pdf" | "web",
      href: d.href,
      note: d.note,
    })),
    faqs: faqRows.map((f) => ({ question: f.question, answer: f.answer })),
  };
}

/* ------------------------------ create product ---------------------------- */

export interface AdminCreateProductInput {
  name: string;
  sku: string;
  categoryId: string;
  brandId: string;
  priceCents: number;
  slug?: string;
  tagline?: string;
  description?: string;
  /** Sourcing line — must match a catalog-origin dbValue (admin dropdown). */
  origin?: string;
}

/** Creates a DRAFT product (published_at NULL) + inventory + FTS rows atomically. */
export async function adminCreateProduct(input: AdminCreateProductInput): Promise<AdminResult<{ id: string; slug: string }>> {
  const db = await getDb();

  const brand = await db.get<{ id: string; name: string }>(`SELECT id, name FROM brands WHERE id = ?`, [input.brandId]);
  if (!brand) return failure("validation", "Choose a brand that exists.");
  const category = await db.get<{ id: string; name: string }>(`SELECT id, name FROM categories WHERE id = ?`, [input.categoryId]);
  if (!category) return failure("validation", "Choose a category that exists.");

  const skuTaken = await db.get<{ id: string }>(`SELECT id FROM products WHERE sku = ?`, [input.sku]);
  if (skuTaken) return failure("conflict", `SKU "${input.sku}" is already in use by another product.`);

  const slug = await uniqueSlug("products", slugify(input.slug || input.name));
  const id = newId("prd");
  const now = new Date().toISOString();
  const tagline = input.tagline?.trim() || `${input.name} — new listing`;
  const description = input.description?.trim() || "Full description coming soon.";

  await db.batch([
    {
      sql: `INSERT INTO products
              (id, slug, name, brand_id, category_id, sku, tagline, description,
               price_cents, origin, published_at, created_at, updated_at, version)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 1)`,
      params: [id, slug, input.name, input.brandId, input.categoryId, input.sku, tagline, description, input.priceCents, input.origin?.trim() || null, now, now],
    },
    {
      sql: `INSERT INTO inventory (product_id, variant_id, qty_on_hand, qty_reserved, updated_at)
            VALUES (?, '', 0, 0, ?)`,
      params: [id, now],
    },
    {
      sql: `INSERT INTO product_fts (product_id, name, brand, tagline, description, keywords)
            VALUES (?, ?, ?, ?, ?, ?)`,
      params: [
        id,
        input.name,
        brand.name,
        tagline,
        description,
        // Contextual searchability from day one: origin, category, SKU and
        // model are searchable even before the operator authors keywords.
        composeSearchKeywords({
          name: input.name,
          brand: brand.name,
          origin: input.origin?.trim() || null,
          category: category.name,
          sku: input.sku,
        }),
      ],
    },
  ]);

  invalidateCache("catalog:");
  revalidateStorefrontCatalog();
  return { ok: true, data: { id, slug } };
}

/* ------------------------------ update product ---------------------------- */

/**
 * Full editor patch (AdminProductPatch). Column writes for scalar fields,
 * replace-all for images/specs/documents, UPDATE-only for variants.
 * Optimistic concurrency via expectedVersion; FTS is reindexed in-batch.
 */
export async function adminUpdateProduct(id: string, patch: AdminProductPatch): Promise<AdminResult<{ version: number; slug: string }>> {
  const db = await getDb();

  const row = await db.get<AdminProductListRow & {
    model: string | null;
    tagline: string;
    description: string;
    nicotine_strength: string | null;
    origin: string | null;
    keywords: string | null;
    brand_name: string | null;
  }>(
    `SELECT p.id, p.slug, p.name, p.sku,
            p.brand_id, b.name AS brand_name,
            p.category_id, c.name AS category_name,
            p.price_cents, p.compare_at_cents, p.published_at,
            p.is_featured, p.is_new, p.editorial_availability,
            p.low_stock_threshold, p.version, p.updated_at,
            COALESCE(inv.qty_on_hand, 0) AS qty_on_hand,
            p.model, p.tagline, p.description, p.nicotine_strength, p.origin, p.keywords
     FROM products p
     LEFT JOIN brands b ON b.id = p.brand_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN inventory inv ON inv.product_id = p.id AND inv.variant_id = ''
     WHERE p.id = ? OR p.slug = ?`,
    [id, id]
  );
  if (!row) return failure("not_found", "No product found.");

  if (patch.expectedVersion !== undefined && patch.expectedVersion !== row.version) {
    return failure("conflict", "Someone else updated this product — reload to continue.");
  }

  // Category / brand must exist when being changed.
  let brandName = row.brand_name ?? "";
  if (patch.brandId !== undefined && patch.brandId !== row.brand_id) {
    const brand = await db.get<{ id: string; name: string }>(`SELECT id, name FROM brands WHERE id = ?`, [patch.brandId]);
    if (!brand) return failure("validation", "Choose a brand that exists.");
    brandName = brand.name;
  }
  // Final category name feeds the FTS reindex below (category is searchable).
  let categoryName = row.category_name ?? "";
  if (patch.categoryId !== undefined && patch.categoryId !== row.category_id) {
    const category = await db.get<{ id: string; name: string }>(`SELECT id, name FROM categories WHERE id = ?`, [patch.categoryId]);
    if (!category) return failure("validation", "Choose a category that exists.");
    categoryName = category.name;
  }

  // Money: resolve the final price/compare-at pair and keep the CHECK happy.
  const finalPriceCents = patch.priceCents ?? row.price_cents;
  const finalCompareCents =
    patch.compareAtCents !== undefined ? patch.compareAtCents : row.compare_at_cents;
  if (finalCompareCents !== null && finalCompareCents < finalPriceCents) {
    return failure("validation", "Compare-at price must be greater than or equal to the price.");
  }

  // Images replace-all: every referenced asset must exist (FK is RESTRICT).
  if (patch.images) {
    const assetIds = [...new Set(patch.images.map((img) => img.mediaAssetId))];
    for (let i = 0; i < assetIds.length; i += 90) {
      const chunk = assetIds.slice(i, i + 90);
      const placeholders = chunk.map(() => "?").join(",");
      const found = await db.all<{ id: string }>(
        `SELECT id FROM media_assets WHERE id IN (${placeholders}) AND deleted_at IS NULL`,
        chunk
      );
      if (found.length !== chunk.length) {
        return failure("validation", "One of the selected images is no longer in the media library — remove it and save again.");
      }
    }
  }

  // Variants: updates/deletes must reference ids that belong to this product;
  // creates must be colour/origin rows with a valid optional image asset.
  if (
    (patch.variantUpdates && patch.variantUpdates.length > 0) ||
    (patch.variantDeletes && patch.variantDeletes.length > 0)
  ) {
    const variantRows = await db.all<{ id: string }>(`SELECT id FROM product_variants WHERE product_id = ?`, [row.id]);
    const owned = new Set(variantRows.map((v) => v.id));
    for (const update of patch.variantUpdates ?? []) {
      if (!owned.has(update.id)) {
        return failure("validation", "One of the variants no longer belongs to this product — reload and try again.");
      }
    }
    for (const deleteId of patch.variantDeletes ?? []) {
      if (!owned.has(deleteId)) {
        return failure("validation", "One of the variants to remove no longer belongs to this product — reload and try again.");
      }
    }
  }
  const createInputs = patch.variantCreates ?? [];
  for (const create of createInputs) {
    if (create.type !== "color" && create.type !== "origin" && create.type !== "flavor") {
      return failure("validation", "New variants can only be colours, origins or flavours.");
    }
    if (!create.label.trim()) {
      return failure("validation", "Every new colour/origin/flavour needs a name.");
    }
  }
  // Attached variant photos must resolve to live media-library assets.
  const variantMediaIds = [
    ...createInputs.map((c) => c.imageMediaId).filter((id): id is string => Boolean(id)),
    ...(patch.variantUpdates ?? []).map((u) => u.imageMediaId).filter((id): id is string => Boolean(id)),
  ];
  if (variantMediaIds.length > 0) {
    const assetIds = [...new Set(variantMediaIds)];
    for (let i = 0; i < assetIds.length; i += 90) {
      const chunk = assetIds.slice(i, i + 90);
      const placeholders = chunk.map(() => "?").join(",");
      const found = await db.all<{ id: string }>(
        `SELECT id FROM media_assets WHERE id IN (${placeholders}) AND deleted_at IS NULL`,
        chunk
      );
      if (found.length !== chunk.length) {
        return failure("validation", "One of the selected variant photos is no longer in the media library — pick it again and save.");
      }
    }
  }

  const now = new Date().toISOString();
  const statements: Array<{ sql: string; params?: unknown[] }> = [];

  // Product columns (single UPDATE, version bump included).
  const sets: string[] = [`version = version + 1`, `updated_at = ?`];
  const setParams: unknown[] = [now];
  const setColumn = (column: string, value: unknown) => {
    sets.push(`${column} = ?`);
    setParams.push(value);
  };
  if (patch.name !== undefined) setColumn("name", patch.name);
  if (patch.model !== undefined) setColumn("model", patch.model);
  if (patch.tagline !== undefined) setColumn("tagline", patch.tagline);
  if (patch.description !== undefined) setColumn("description", patch.description);
  if (patch.priceCents !== undefined) setColumn("price_cents", patch.priceCents);
  if (patch.compareAtCents !== undefined) setColumn("compare_at_cents", patch.compareAtCents);
  if (patch.featured !== undefined) setColumn("is_featured", patch.featured ? 1 : 0);
  if (patch.isNew !== undefined) setColumn("is_new", patch.isNew ? 1 : 0);
  if (patch.nicotineStrength !== undefined) setColumn("nicotine_strength", patch.nicotineStrength);
  if (patch.origin !== undefined) setColumn("origin", patch.origin);
  if (patch.keywords !== undefined) setColumn("keywords", patch.keywords);
  if (patch.lowStockThreshold !== undefined) setColumn("low_stock_threshold", patch.lowStockThreshold);
  if (patch.warnings !== undefined) setColumn("warnings_json", JSON.stringify(patch.warnings));
  if (patch.conformity !== undefined) setColumn("conformity_json", JSON.stringify(patch.conformity));
  if (patch.brandId !== undefined) setColumn("brand_id", patch.brandId);
  if (patch.categoryId !== undefined) setColumn("category_id", patch.categoryId);
  if (patch.setOutOfStock) setColumn("editorial_availability", "unavailable");
  else if (patch.clearOutOfStock) setColumn("editorial_availability", null);
  if (patch.publish !== undefined) setColumn("published_at", patch.publish ? (row.published_at ?? now) : null);
  if (patch.expectedVersion !== undefined) {
    // CAS predicate: the UPDATE only lands when the version is unchanged.
    statements.push({
      sql: `UPDATE products SET ${sets.join(", ")} WHERE id = ? AND version = ?`,
      params: [...setParams, row.id, row.version],
    });
  } else {
    statements.push({ sql: `UPDATE products SET ${sets.join(", ")} WHERE id = ?`, params: [...setParams, row.id] });
  }

  // Product-level stock.
  if (patch.restockQty !== undefined) {
    statements.push({
      sql: `INSERT INTO inventory (product_id, variant_id, qty_on_hand, qty_reserved, updated_at)
            VALUES (?, '', ?, 0, ?)
            ON CONFLICT(product_id, variant_id) DO UPDATE SET qty_on_hand = excluded.qty_on_hand, updated_at = excluded.updated_at`,
      params: [row.id, patch.restockQty, now],
    });
  }

  // Images replace-all (position = array index).
  if (patch.images) {
    statements.push({ sql: `DELETE FROM product_images WHERE product_id = ?`, params: [row.id] });
    patch.images.forEach((img, index) => {
      statements.push({
        sql: `INSERT INTO product_images (id, product_id, media_asset_id, alt, position) VALUES (?, ?, ?, ?, ?)`,
        params: [newId("img"), row.id, img.mediaAssetId, img.alt ?? null, index],
      });
    });
  }

  // Spec groups replace-all (entries cascade with their group).
  if (patch.specGroups) {
    statements.push({ sql: `DELETE FROM product_spec_groups WHERE product_id = ?`, params: [row.id] });
    patch.specGroups.forEach((group, gi) => {
      const groupId = newId("spg");
      statements.push({
        sql: `INSERT INTO product_spec_groups (id, product_id, title, position) VALUES (?, ?, ?, ?)`,
        params: [groupId, row.id, group.title, gi],
      });
      group.entries.forEach((entry, ei) => {
        statements.push({
          sql: `INSERT INTO product_spec_entries (id, group_id, label, value, position) VALUES (?, ?, ?, ?, ?)`,
          params: [newId("spe"), groupId, entry.label, entry.value, ei],
        });
      });
    });
  }

  // Documents replace-all.
  if (patch.documents) {
    statements.push({ sql: `DELETE FROM product_documents WHERE product_id = ?`, params: [row.id] });
    patch.documents.forEach((doc) => {
      statements.push({
        sql: `INSERT INTO product_documents (id, product_id, title, type, href, note) VALUES (?, ?, ?, ?, ?, ?)`,
        params: [newId("doc"), row.id, doc.title, doc.type, doc.href ?? null, doc.note ?? null],
      });
    });
  }

  // FAQs replace-all — empty array clears all FAQs (the storefront panel
  // is invisible when none exist). Mirrors product_faqs.id/question/answer/
  // position; the table has no FK to media or variants, so a plain DELETE +
  // INSERT batch is safe and idempotent.
  if (patch.faqs) {
    statements.push({ sql: `DELETE FROM product_faqs WHERE product_id = ?`, params: [row.id] });
    patch.faqs.forEach((faq, index) => {
      statements.push({
        sql: `INSERT INTO product_faqs (id, product_id, question, answer, position) VALUES (?, ?, ?, ?, ?)`,
        params: [newId("pfq"), row.id, faq.question, faq.answer, index],
      });
    });
  }

  // Variant deletes — colours/origins are freely editable; cart lines that
  // referenced a removed option resolve to a blocked line (never a crash).
  // Variant inventory rows for the removed option are cleaned up too.
  if (patch.variantDeletes) {
    for (const deleteId of patch.variantDeletes) {
      statements.push({
        sql: `DELETE FROM product_variants WHERE id = ? AND product_id = ?`,
        params: [deleteId, row.id],
      });
      statements.push({
        sql: `DELETE FROM inventory WHERE product_id = ? AND variant_id = ?`,
        params: [row.id, deleteId],
      });
    }
  }

  // Variant creates — append colour/origin rows after the current last row
  // of the same type.
  if (createInputs.length > 0) {
    for (const create of createInputs) {
      const maxRow = await db.get<{ max_pos: number | null }>(
        `SELECT MAX(position) AS max_pos FROM product_variants WHERE product_id = ? AND type = ?`,
        [row.id, create.type]
      );
      statements.push({
        sql: `INSERT INTO product_variants
                (id, product_id, label, type, swatch, meta, image_media_id, available, price_delta_cents, position)
              VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
        params: [
          newId("var"),
          row.id,
          create.label.trim(),
          create.type,
          create.swatch?.trim() || null,
          create.imageMediaId?.trim() || null,
          create.available === false ? 0 : 1,
          create.priceDeltaCents ?? 0,
          (maxRow?.max_pos ?? -1) + 1,
        ],
      });
    }
  }

  // Variant updates — availability / price / label / swatch / photo. Column
  // writes are dynamic: an undefined field keeps its current value.
  if (patch.variantUpdates) {
    for (const update of patch.variantUpdates) {
      const sets: string[] = ["available = ?", "price_delta_cents = ?"];
      const params: unknown[] = [update.available ? 1 : 0, update.priceDeltaCents];
      if (update.label !== undefined) {
        sets.push("label = ?");
        params.push(update.label);
      }
      if (update.swatch !== undefined) {
        sets.push("swatch = ?");
        params.push(update.swatch?.trim() || null);
      }
      if (update.imageMediaId !== undefined) {
        sets.push("image_media_id = ?");
        params.push(update.imageMediaId?.trim() || null);
      }
      statements.push({
        sql: `UPDATE product_variants SET ${sets.join(", ")} WHERE id = ? AND product_id = ?`,
        params: [...params, update.id, row.id],
      });
    }
  }

  // FTS reindex in the same batch — final editorial values are known here.
  // Variant labels are resolved first (existing rows + this patch's creates,
  // renames and removals) so origin lines and flavours stay searchable the
  // moment the operator edits them.
  const variantLabelRows = await db.all<{ id: string; label: string }>(
    `SELECT id, label FROM product_variants WHERE product_id = ?`,
    [row.id]
  );
  const removedVariantIds = new Set(patch.variantDeletes ?? []);
  const variantLabels: string[] = [];
  for (const variant of variantLabelRows) {
    if (removedVariantIds.has(variant.id)) continue;
    const rename = patch.variantUpdates?.find((u) => u.id === variant.id && u.label !== undefined);
    variantLabels.push(rename?.label ?? variant.label);
  }
  for (const create of patch.variantCreates ?? []) variantLabels.push(create.label);
  statements.push({
    sql: `INSERT INTO product_fts (product_id, name, brand, tagline, description, keywords)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(product_id) DO UPDATE SET name = excluded.name, brand = excluded.brand,
            tagline = excluded.tagline, description = excluded.description, keywords = excluded.keywords`,
    params: [
      row.id,
      patch.name ?? row.name,
      brandName,
      patch.tagline ?? row.tagline,
      patch.description ?? row.description,
      // ENRICHED keyword payload — admin keywords stay authoritative, then
      // variant labels (origin lines / flavours), then structured context.
      composeSearchKeywords({
        name: patch.name ?? row.name,
        brand: brandName,
        keywords: patch.keywords !== undefined ? patch.keywords : row.keywords,
        origin: patch.origin !== undefined ? patch.origin : row.origin,
        category: categoryName,
        model: patch.model !== undefined ? patch.model : row.model,
        sku: row.sku,
        nicotineStrength: patch.nicotineStrength !== undefined ? patch.nicotineStrength : row.nicotine_strength,
        variantLabels,
      }),
    ],
  });

  try {
    await db.batch(statements);
  } catch (error) {
    if (isForeignKeyError(error)) {
      return failure("validation", "A referenced record (image, category or brand) no longer exists — reload and try again.");
    }
    throw error;
  }

  const fresh = await db.get<{ version: number }>(`SELECT version FROM products WHERE id = ?`, [row.id]);
  if (patch.expectedVersion !== undefined && (fresh?.version ?? 0) !== row.version + 1) {
    return failure("conflict", "Someone else updated this product — reload to continue.");
  }

  // Rating write — isolated from the main batch so a pre-migration
  // deployment (no product_ratings table yet) can never fail the save of
  // the other fields; the editor just shows the rating as unset.
  if (patch.rating !== undefined) {
    try {
      if (patch.rating === null) {
        await db.run(`DELETE FROM product_ratings WHERE product_id = ?`, [row.id]);
      } else {
        await db.run(
          `INSERT INTO product_ratings (product_id, rating_value, rating_count, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(product_id) DO UPDATE SET
             rating_value = excluded.rating_value,
             rating_count = excluded.rating_count,
             updated_at = excluded.updated_at`,
          [row.id, patch.rating.value, patch.rating.count, now]
        );
      }
    } catch (error) {
      console.warn(`[catalog] rating write skipped for ${row.id}:`, error);
    }
  }

  invalidateCache("catalog:");
  revalidateStorefrontCatalog();
  // slug travels back so the route can announce the changed URL to
  // IndexNow (see src/server/indexnow.ts).
  return { ok: true, data: { version: fresh?.version ?? row.version + 1, slug: row.slug } };
}

/* ------------------------------ delete product ---------------------------- */

export async function adminDeleteProduct(id: string): Promise<AdminResult<{ slug: string; name: string }>> {
  const db = await getDb();
  const row = await db.get<{ id: string; slug: string; name: string }>(
    `SELECT id, slug, name FROM products WHERE id = ? OR slug = ?`,
    [id, id]
  );
  if (!row) return failure("not_found", "No product found.");

  // FKs from cart_items/saved_items CASCADE and order_items SET NULL, so a
  // bare DELETE would silently wipe customer carts/saved lists and unlink
  // historical orders. Enforce the documented 409 contract explicitly.
  const refs = await db.get<{ c: number }>(
    `SELECT (SELECT COUNT(*) FROM order_items WHERE product_id = ?)
          +  (SELECT COUNT(*) FROM cart_items WHERE product_id = ?)
          +  (SELECT COUNT(*) FROM saved_items WHERE product_id = ?) AS c`,
    [row.id, row.id, row.id]
  );
  if ((refs?.c ?? 0) > 0) {
    return failure("conflict", "This product has orders, carts or saved references — unpublish it instead of deleting.");
  }

  try {
    // FTS is external-content: remove the index row before the product.
    await db.batch([
      { sql: `DELETE FROM product_fts WHERE product_id = ?`, params: [row.id] },
      { sql: `DELETE FROM products WHERE id = ?`, params: [row.id] },
    ]);
  } catch (error) {
    if (isForeignKeyError(error)) {
      return failure("conflict", "This product has orders or saved references — unpublish it instead of deleting.");
    }
    throw error;
  }
  // Rating row cleanup — best-effort (pre-migration deployments have no
  // product_ratings table; ON DELETE CASCADE covers migrated ones anyway).
  try {
    await db.run(`DELETE FROM product_ratings WHERE product_id = ?`, [row.id]);
  } catch {
    /* table not migrated yet — nothing to clean */
  }
  invalidateCache("catalog:");
  revalidateStorefrontCatalog();
  return { ok: true, data: { slug: row.slug, name: row.name } };
}

/* ------------------------------ brands (admin) ---------------------------- */

export interface AdminBrandInput {
  name: string;
  slug?: string;
  tagline?: string;
  blurb?: string;
  description?: string;
  origin?: string;
  established?: string;
  accent?: Brand["accent"];
  featured?: boolean;
}

export async function adminCreateBrand(input: AdminBrandInput): Promise<AdminResult<{ id: string; slug: string }>> {
  const db = await getDb();
  const nameTaken = await db.get<{ id: string }>(`SELECT id FROM brands WHERE name = ?`, [input.name]);
  if (nameTaken) return failure("conflict", `A brand named "${input.name}" already exists.`);

  const slug = await uniqueSlug("brands", slugify(input.slug || input.name));
  const id = newId("brd");
  const now = new Date().toISOString();
  const tagline = input.tagline?.trim() || `${input.name} at TereaCOD`;
  const blurb = input.blurb?.trim() || `Authentic ${input.name} stock, delivered UAE-wide.`;

  await db.batch([
    {
      sql: `INSERT INTO brands (id, slug, name, tagline, blurb, description, origin, established, accent, featured, position, created_at, updated_at)
            SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(position), 0) + 1, ?, ? FROM brands`,
      params: [
        id,
        slug,
        input.name,
        tagline,
        blurb,
        input.description?.trim() || blurb,
        input.origin?.trim() || null,
        input.established?.trim() || null,
        input.accent ?? "violet",
        input.featured ? 1 : 0,
        now,
        now,
      ],
    },
  ]);
  invalidateCache("catalog:");
  revalidateStorefrontCatalog();
  return { ok: true, data: { id, slug } };
}

export async function adminUpdateBrand(
  id: string,
  patch: Partial<Pick<Brand, "name" | "tagline" | "blurb" | "description" | "origin" | "established" | "accent" | "featured">>
): Promise<AdminResult<{ id: string; slug: string }>> {
  const db = await getDb();
  const row = await db.get<{ id: string; name: string; slug: string }>(`SELECT id, name, slug FROM brands WHERE id = ?`, [id]);
  if (!row) return failure("not_found", "No brand found.");

  if (patch.name !== undefined && patch.name !== row.name) {
    const taken = await db.get<{ id: string }>(`SELECT id FROM brands WHERE name = ? AND id != ?`, [patch.name, row.id]);
    if (taken) return failure("conflict", `A brand named "${patch.name}" already exists.`);
  }

  const sets: string[] = [`updated_at = ?`];
  const params: unknown[] = [new Date().toISOString()];
  const setColumn = (column: string, value: unknown) => {
    sets.push(`${column} = ?`);
    params.push(value);
  };
  if (patch.name !== undefined) setColumn("name", patch.name);
  if (patch.tagline !== undefined) setColumn("tagline", patch.tagline);
  if (patch.blurb !== undefined) setColumn("blurb", patch.blurb);
  if (patch.description !== undefined) setColumn("description", patch.description);
  if (patch.origin !== undefined) setColumn("origin", patch.origin);
  if (patch.established !== undefined) setColumn("established", patch.established);
  if (patch.accent !== undefined) setColumn("accent", patch.accent);
  if (patch.featured !== undefined) setColumn("featured", patch.featured ? 1 : 0);

  await db.run(`UPDATE brands SET ${sets.join(", ")} WHERE id = ?`, [...params, row.id]);
  invalidateCache("catalog:");
  revalidateStorefrontCatalog();
  return { ok: true, data: { id: row.id, slug: row.slug } };
}

export async function adminDeleteBrand(id: string): Promise<AdminResult<{ id: string }>> {
  const db = await getDb();
  const row = await db.get<{ id: string; name: string }>(`SELECT id, name FROM brands WHERE id = ?`, [id]);
  if (!row) return failure("not_found", "No brand found.");

  const refs = await db.get<{ c: number }>(`SELECT COUNT(*) AS c FROM products WHERE brand_id = ?`, [row.id]);
  if ((refs?.c ?? 0) > 0) {
    return failure("conflict", `${refs?.c} product${(refs?.c ?? 0) === 1 ? "" : "s"} still reference this brand — move them to another brand first.`);
  }

  try {
    await db.run(`DELETE FROM brands WHERE id = ?`, [row.id]);
  } catch (error) {
    if (isForeignKeyError(error)) {
      return failure("conflict", "Products still reference this brand — move them to another brand first.");
    }
    throw error;
  }
  invalidateCache("catalog:");
  revalidateStorefrontCatalog();
  return { ok: true, data: { id: row.id } };
}

/* ---------------------------- categories (admin) --------------------------- */

export interface AdminCategoryInput {
  name: string;
  slug?: string;
  description?: string;
  longDescription?: string;
  accent?: CatalogCategory["accent"];
  featured?: boolean;
}

export async function adminCreateCategory(input: AdminCategoryInput): Promise<AdminResult<{ id: string; slug: string }>> {
  const db = await getDb();
  const slug = await uniqueSlug("categories", slugify(input.slug || input.name));
  const id = newId("cat");
  const now = new Date().toISOString();
  const description = input.description?.trim() || `${input.name} curated by the TereaCOD team.`;

  await db.batch([
    {
      sql: `INSERT INTO categories (id, slug, name, description, long_description, accent, featured, position, created_at, updated_at)
            SELECT ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(position), 0) + 1, ?, ? FROM categories`,
      params: [
        id,
        slug,
        input.name,
        description,
        input.longDescription?.trim() || null,
        input.accent ?? "violet",
        input.featured ? 1 : 0,
        now,
        now,
      ],
    },
  ]);
  invalidateCache("catalog:");
  revalidateStorefrontCatalog();
  return { ok: true, data: { id, slug } };
}

export async function adminUpdateCategory(
  id: string,
  patch: Partial<Pick<CatalogCategory, "name" | "description" | "accent" | "featured"> & { longDescription?: string | null }>
): Promise<AdminResult<{ id: string; slug: string }>> {
  const db = await getDb();
  const row = await db.get<{ id: string; slug: string }>(`SELECT id, slug FROM categories WHERE id = ?`, [id]);
  if (!row) return failure("not_found", "No category found.");

  const sets: string[] = [`updated_at = ?`];
  const params: unknown[] = [new Date().toISOString()];
  const setColumn = (column: string, value: unknown) => {
    sets.push(`${column} = ?`);
    params.push(value);
  };
  if (patch.name !== undefined) setColumn("name", patch.name);
  if (patch.description !== undefined) setColumn("description", patch.description);
  if (patch.longDescription !== undefined) setColumn("long_description", patch.longDescription);
  if (patch.accent !== undefined) setColumn("accent", patch.accent);
  if (patch.featured !== undefined) setColumn("featured", patch.featured ? 1 : 0);

  await db.run(`UPDATE categories SET ${sets.join(", ")} WHERE id = ?`, [...params, row.id]);
  invalidateCache("catalog:");
  revalidateStorefrontCatalog();
  return { ok: true, data: { id: row.id, slug: row.slug } };
}

export async function adminDeleteCategory(id: string): Promise<AdminResult<{ id: string }>> {
  const db = await getDb();
  const row = await db.get<{ id: string; name: string }>(`SELECT id, name FROM categories WHERE id = ?`, [id]);
  if (!row) return failure("not_found", "No category found.");

  const refs = await db.get<{ c: number }>(`SELECT COUNT(*) AS c FROM products WHERE category_id = ?`, [row.id]);
  if ((refs?.c ?? 0) > 0) {
    return failure("conflict", `${refs?.c} product${(refs?.c ?? 0) === 1 ? "" : "s"} still sit in this category — move them first.`);
  }

  try {
    await db.run(`DELETE FROM categories WHERE id = ?`, [row.id]);
  } catch (error) {
    if (isForeignKeyError(error)) {
      return failure("conflict", "Products still reference this category — move them first.");
    }
    throw error;
  }
  invalidateCache("catalog:");
  revalidateStorefrontCatalog();
  return { ok: true, data: { id: row.id } };
}
