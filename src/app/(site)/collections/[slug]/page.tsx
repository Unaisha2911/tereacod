import type { Metadata } from "next";
import { Link } from "@/components/shared/shop-link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CatalogBrowser } from "@/components/shared/catalog-browser";
import { toCardItems } from "@/lib/catalog-card";
import { SeoContent } from "@/components/shared/seo-content";
import { getBrands, getCategories, getCategoryBySlugRepo } from "@/server/data";
import { listProducts } from "@/server/repos/catalog";
import { ORIGIN_LINES } from "@/lib/catalog-origin";
import { breadcrumbJsonLd, canonical, itemListJsonLd, JsonLd, metaDescription, siteUrl } from "@/lib/seo";

/** ISR (catalog) — prerender on first request against the real D1/KV
 *  binding (NOT the CI build DB), then revalidate every 300s via the
 *  OpenNext R2 incremental cache. Cached views serve with ZERO D1/KV
 *  reads — what keeps busy pages inside the Workers CPU budget. Admin
 *  writes call revalidatePath so edits surface without the window. */
export const revalidate = 300;

interface CollectionPageProps {
  params: Promise<{ slug: string }>;
  /**
   * NOTE: deliberately NO searchParams — a ?brand= facet handled here
   * would force per-request rendering (no ISR caching, real CPU on every
   * view under the Workers free plan's ~10 ms cap). The brand facet is
   * applied CLIENT-SIDE by the CatalogBrowser island (URL ?brand= read on
   * mount, filtered batches from the catalog API), so this page stays
   * ISR-cacheable while the filter UX is identical.
   */
}

// ISR on-demand: generateStaticParams returns an empty set so NOTHING is
// prerendered at build time — a build-time slug enumeration would read the
// CI runner's empty db/tereacod.db AND contend for the fresh SQLite file with
// the parallel page-data workers (the historical "database is locked" build
// failure). With dynamicParams = true (default) + revalidate above, every
// collection slug is generated on FIRST request against the real D1 binding
// and cached in the OpenNext R2 incremental cache for the revalidate window.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlugRepo(slug);
  // Unknown slug: the body raises notFound() (real 404 status under the
  // (site) loading boundary — metadata-level notFound would flush a 200
  // soft-404). Metadata degrades to a noindex block for the 404 shell.
  if (!category) {
    return {
      title: "Page not found",
      robots: { index: false, follow: false },
    };
  }
  // Same paginated read the page body renders — the isolate cache dedupes
  // both executions into ONE catalog query (the former getProducts()
  // hydrate loaded EVERY product twice per request just to filter by slug
  // in JS and read .length).
  const shelf = await listProducts({ categorySlug: category.slug, page: 1, pageSize: 16 });
  // SEO: stable title (no stock count — counts churn with every audit
  // pass) and a description composed from the admin-authored category
  // copy, sentence-truncated to the SERP budget (was 240+ chars and
  // duplicated the "UAE-wide delivery from Dubai" phrase).
  const title = `${category.name} — Buy Online in UAE`;
  const description = metaDescription(
    `${category.description} AED pricing, cash or card on delivery, UAE-wide delivery from Dubai.`
  );
  return {
    title,
    description,
    keywords: [
      `${category.name} uae`,
      `${category.name} dubai`,
      `buy ${category.name.toLowerCase()} online uae`,
      "terea delivery uae",
      "terea cash on delivery",
    ],
    ...canonical(`/collections/${category.slug}`),
    // Shallow-merge replaces the layout OG object — restate the fallback art.
    openGraph: {
      title,
      description,
      url: siteUrl(`/collections/${category.slug}`),
      type: "website",
      siteName: "TereaCOD",
      locale: "en_AE",
      images: [{ url: siteUrl("/og-image.jpg"), width: 1200, height: 630, alt: `TereaCOD — ${category.name} UAE` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [siteUrl("/og-image.jpg")],
    },
  };
}

/** Collection detail — every stocked product on one category shelf.
 *
 *  Listing UX: the discover page's FULL filter stack — scoped search, the
 *  category chip row (this collection active, siblings one click away),
 *  the origin-line chips, availability capsules and sort — over a
 *  16-per-batch "Load more" grid (no numbered pagination). The
 *  collection description renders BELOW the product shelf (it used to
 *  sit in the header and push the grid below the fold) — products lead
 *  the page, editorial copy follows.
 *
 *  BRAND FACET (?brand=): applied CLIENT-SIDE by the island (see the
 *  interface note) — the page itself renders the base category shelf and
 *  stays ISR-cacheable. Brand pages link here with their context carried
 *  along, mirroring how the origin pages accept ?collection= / ?brand=.
 *
 *  SEO: ItemList JSON-LD up top, keyword-rich editorial copy below the
 *  Load more control, plus origin landing-page links so crawlers can
 *  reach /origin/* from every shelf. */
export default async function CollectionPage({ params }: CollectionPageProps) {
  const { slug } = await params;
  const category = await getCategoryBySlugRepo(slug);
  if (!category) notFound();

  // Brand directory for the client-side ?brand= facet chip labels.
  const [brands, categories] = await Promise.all([getBrands(), getCategories()]);

  // FIRST 16 server-rendered (one category-scoped catalog query + its
  // hydrate, cached 10s + ISR 300s); the CatalogBrowser fetches later
  // batches from /api/v1/catalog/products on demand. Nothing loads the
  // whole shelf.
  const shelf = await listProducts({ categorySlug: category.slug, page: 1, pageSize: 16 });
  const items = shelf.items;

  return (
    <section className="relative">
      {/* BreadcrumbList + ItemList rich results mirror the visible shelf. */}
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { label: "Home", href: "/" },
            { label: "Collections", href: "/collections" },
            { label: category.name },
          ]),
          itemListJsonLd(items, `${category.name} — TereaCOD UAE`),
        ]}
      />
      <PageContainer className="relative z-10">
        <div className="pt-6">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Collections", href: "/collections" },
              { label: category.name },
            ]}
          />
        </div>

        <header className="max-w-2xl pb-8 pt-8">
          <p className="text-label font-medium uppercase tracking-[0.22em] text-violet-soft">Shop collection</p>
          <h1 className="pt-3 text-h1 font-bold">{category.name}</h1>
          <div className="flex flex-wrap items-center gap-2 pt-6">
            <span className="inline-flex min-h-9 items-center rounded-full border border-line bg-elevated/45 px-3.5 text-[0.8rem] text-muted-foreground">
              {shelf.total} {shelf.total === 1 ? "product" : "products"}
            </span>
          </div>
        </header>

        <CatalogBrowser
          initialItems={toCardItems(items)}
          total={shelf.total}
          query={{ collection: category.slug }}
          showOriginFilter
          originFilterContext={{ collection: category.slug }}
          showSearch
          searchPlaceholder={`Search ${category.name.toLowerCase()}…`}
          showAvailability
          categories={categories.map((c) => ({ slug: c.slug, name: c.name }))}
          activeCategorySlug={category.slug}
          knownBrands={brands.map((b) => ({ slug: b.slug, name: b.name }))}
          emptyTitle="Nothing in this collection yet"
          emptyBody="New records are added as their documentation completes. Explore the full range in the meantime."
        />

        {/* Collection description — lives BELOW the product shelf (moved out
            of the header, which pushed the grid below the fold). */}
        <section
          aria-label={`About the ${category.name} collection`}
          className="mt-16 border-t border-line pt-10"
        >
          <div className="max-w-3xl">
            <h2 className="font-display text-h3 font-semibold text-foreground">
              About the {category.name} collection
            </h2>
            <p className="mt-4 text-[0.95rem] leading-relaxed text-muted-foreground">
              {category.longDescription ?? category.description}
            </p>
          </div>
        </section>

        <SeoContent
          title={`${category.name} delivered across the UAE`}
          blocks={[
            {
              heading: "TEREA delivery to every emirate",
              paragraphs: [
                "Every listing on this shelf ships from our Dubai warehouse with UAE-wide delivery — Dubai, Abu Dhabi, Sharjah, Ajman, Ras Al Khaimah, Fujairah, Umm Al Quwain and Al Ain. Orders placed before the daily cut-off are dispatched the same day, and packs arrive factory-sealed with AED pricing shown up front, so the price you see is the price you pay at the door.",
                "Use the origin filter above to narrow the shelf to a single sourcing line — Uzbekistan, Tajikistan, Kyrgyzstan, Indonesia, Switzerland (Duty Free), Japan or Italy — or load more to keep browsing. Each origin line has its own landing page with delivery details, flavour guides and per-line pricing.",
              ],
            },
            {
              heading: "Cash on delivery or card on delivery",
              paragraphs: [
                "TereaCOD is built around COD — cash on delivery or card on delivery at your door. No prepayment, no card fees and no account required: pick your flavour, choose your origin line, and pay the courier when the order arrives. Card terminals travel with every driver, so you can tap, insert or pay cash in one stop.",
                "Every pack of 20 sticks is priced from AED 45 with any origin-line premium shown on the listing and confirmed at checkout — never added at the door. Age verification applies on delivery in line with UAE tobacco rules.",
              ],
            },
            {
              heading: "Why order from TereaCOD",
              paragraphs: [
                "TereaCOD stocks only IQOS ILUMA-compatible TEREA sticks sourced through verified channels, with every listing stating its origin line, pack format and flavour profile in plain language. Stock levels update in real time, out-of-pack lines are hidden from quick-add, and support is one WhatsApp message away if you need a hand choosing between lines.",
              ],
            },
          ]}
          links={[
            ...ORIGIN_LINES.map((line) => ({
              label: `TEREA ${line.chipLabel} sticks`,
              flagCode: line.flagCode,
              href: `/origin/${line.slug}`,
              description: `Shop the ${line.chipLabel} origin line with UAE delivery.`,
            })),
            {
              label: "IQOS ILUMA brand page",
              href: "/brand/iqos-iluma",
              description: "The full TEREA range from one verified supplier network.",
            },
            {
              label: "Browse the full catalog",
              href: "/discover",
              description: "Filter, sort and search every product we stock.",
            },
          ]}
        />

        <div className="flex py-14">
          <Link
            href="/collections"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-5 text-sm text-muted-foreground transition-colors hover:border-violet-glow/50 hover:text-foreground"
            aria-label="Back to all collections"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to collections
          </Link>
        </div>
      </PageContainer>
    </section>
  );
}
