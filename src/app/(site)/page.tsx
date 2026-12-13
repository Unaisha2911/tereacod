import type { Metadata } from "next";
import { HeroSection } from "@/components/homepage/hero-section";
import { OriginSection } from "@/components/homepage/origin-section";
import { PopularSection } from "@/components/homepage/popular-section";
import { NewArrivalsBanner } from "@/components/homepage/new-arrivals-banner";
import { FlavourSection } from "@/components/homepage/flavour-section";
import { CollectionShowcase } from "@/components/homepage/collection-showcase";
import { BrandSection } from "@/components/homepage/brand-section";
import { FreeDeliveryStrip } from "@/components/homepage/free-delivery-strip";
import { TrustSection } from "@/components/homepage/trust-section";
import { CompanySection } from "@/components/homepage/company-section";
import { SupportSection } from "@/components/homepage/support-section";
import { SectionContainer } from "@/components/layout/page-container";
import {
  getBrands,
  getBrandItemCounts,
  getCategories,
  getDeliveryConfigRepo,
  getFlavourFamilies,
  getNewProductCount,
  getOriginProductCounts,
  getPublishedProductCount,
  getSettings,
} from "@/server/data";
import { listProducts } from "@/server/repos/catalog";
import { ORIGIN_LINES } from "@/lib/catalog-origin";
import { toCardItems } from "@/lib/catalog-card";
import { canonical, itemListJsonLd, JsonLd } from "@/lib/seo";

/** ISR (catalog) — prerender on first request against the real D1/KV
 *  binding (NOT the CI build DB), then revalidate every 300s via the
 *  OpenNext R2 incremental cache. Cached views serve with ZERO D1/KV
 *  reads — what keeps busy pages inside the Workers CPU budget. Admin
 *  writes call revalidatePath so edits surface without the window. */
export const revalidate = 300;

export const metadata: Metadata = {
  // `absolute` — the homepage sets its full title itself (85 chars with the
  // template suffix was Ahrefs-flagged; 56 with the brand kept inline).
  title: {
    absolute: "TEREA Delivery UAE — Buy TEREA Sticks Online | TereaCOD",
  },
  description:
    "Order authentic TEREA sticks for IQOS ILUMA online in the UAE — 1-hour delivery from Dubai, UAE-wide shipping, AED pricing, cash or card on delivery.",
  ...canonical("/"),
  openGraph: {
    title: "TEREA Delivery UAE — Buy TEREA Sticks Online | TereaCOD",
    description:
      "TEREA delivery UAE-wide with 1-hour delivery from Dubai and free delivery at AED 300+. Authentic IQOS TEREA heated tobacco sticks across every origin line, paid by cash or card on delivery.",
    url: "/",
    siteName: "TereaCOD",
    type: "website",
    locale: "en_AE",
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "TereaCOD — TEREA delivery across the UAE with cash or card on delivery" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "TEREA Delivery UAE — Buy TEREA Sticks Online | TereaCOD",
    images: ["/og-image.jpg"],
  },
};

/**
 * Homepage — the reference storefront's full section flow, every section
 * fed from the live catalog:
 *
 *   hero (featured carousel + search + dynamic helper chips)
 *   → origins (Discover Our Origins, live counts)
 *   → most popular choices (the FULL TEREA shelf)
 *   → new arrivals banner (isNew products)
 *   → flavours (DB-derived flavour families)
 *   → collections (Shop the Collections cards)
 *   → brand wall (Authentic TEREA. One shop., live counts)
 *   → free delivery strip (delivery config from settings)
 *   → why TereaCOD (assurances) → company facts → support
 *
 * ("Shop by category" was folded away — "Shop the Collections" already
 * covers the same category cards one section later.)
 *
 * Shell chrome (header, footer, bottom nav, age gate) comes from the
 * (site) layout — untouched by this redesign.
 *
 * PERF BUDGET: three bounded list pages (featured 8 / newest 8 / the TEREA
 * shelf) + cached taxonomy counts + settings — no full-catalog hydration
 * on this path.
 */
export default async function HomePage() {
  const [
    featuredPage,
    newestPage,
    tereaPage,
    categories,
    brands,
    brandCounts,
    settings,
    deliveryConfig,
    originCounts,
    flavours,
    productCount,
    newCount,
  ] = await Promise.all([
    listProducts({ sort: "featured", pageSize: 8 }),
    listProducts({ sort: "newest", pageSize: 8 }),
    // The Most Popular Choices shelf carries the WHOLE TEREA brand range
    // (not just the featured 8) — the reference storefront lists every
    // stick there. Bounded by the repo's 48-per-page cap.
    listProducts({ brandSlug: "terea", sort: "featured", pageSize: 48 }),
    getCategories(),
    getBrands(),
    getBrandItemCounts(),
    getSettings(),
    getDeliveryConfigRepo(),
    getOriginProductCounts(),
    getFlavourFamilies(),
    getPublishedProductCount(),
    getNewProductCount(),
  ]);

  // Server-side card projections — the client payload carries only what the
  // sections render (never the full catalog).
  const featuredItems = toCardItems(featuredPage.items);
  // The Most Popular shelf prefers the TEREA brand range but must never
  // blank itself while the catalog HAS stock (admin-authored catalogs can
  // name brands differently) — fall back to the featured shelf, so the
  // "bestsellers land here" placeholder renders ONLY for a truly empty
  // catalog.
  const hasTerea = brands.some((brand) => brand.slug === "terea");
  const tereaItems = toCardItems(tereaPage.items);
  const popularItems = tereaItems.length > 0 ? tereaItems : featuredItems;
  const newItems = toCardItems(newestPage.items.filter((item) => item.isNew)).slice(0, 3);

  // Dynamic search helpers — the brands and collections holding the MOST
  // published products right now, ranked by live count (capped at five).
  // The hero's helper chips re-rank themselves as the catalog restocks
  // instead of hard-coded static entry points.
  const searchHelpers = (
    [
      ...categories.map((category) => ({
        kind: "category" as const,
        label: category.name,
        href: `/collections/${category.slug}`,
        count: category.itemCount ?? 0,
      })),
      ...brands.map((brand) => ({
        kind: "brand" as const,
        label: brand.name,
        href: `/brand/${brand.slug}`,
        count: brandCounts[brand.slug] ?? 0,
      })),
    ]
      .filter((helper) => helper.count > 0)
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  ).slice(0, 5);

  return (
    <>
      {/* ItemList rich result — mirrors the TEREA shelf rendered below. */}
      <JsonLd data={itemListJsonLd(tereaItems, "The TEREA range — TereaCOD UAE")} />

      <HeroSection FEATURED_ITEMS={featuredItems} SEARCH_HELPERS={searchHelpers} />

      <OriginSection COUNTS={originCounts} />

      {/* Compact rhythm between the homepage bands (mobile + desktop). */}
      <SectionContainer spacing="compact">
        <PopularSection
          ITEMS={popularItems}
          CTA_HREF={hasTerea ? "/brand/terea" : "/discover"}
          CTA_LABEL={hasTerea ? "Shop all TEREA" : "Browse the catalog"}
        />
      </SectionContainer>

      <SectionContainer spacing="compact">
        <NewArrivalsBanner ITEMS={newItems} NEW_COUNT={newCount} />
      </SectionContainer>

      <SectionContainer spacing="compact">
        <FlavourSection FLAVOURS={flavours} />
      </SectionContainer>

      <CollectionShowcase CATEGORIES={categories} />

      <BrandSection BRANDS={brands} ITEM_COUNTS={brandCounts} />

      <SectionContainer spacing="compact">
        <FreeDeliveryStrip THRESHOLD_FILS={deliveryConfig.freeThresholdFils} />
      </SectionContainer>

      <TrustSection />

      <CompanySection PRODUCT_COUNT={productCount} ORIGIN_COUNT={ORIGIN_LINES.length} />

      {/* SupportSection carries its own compact SectionContainer. */}
      <SupportSection SITE_SETTINGS={settings} />
    </>
  );
}
