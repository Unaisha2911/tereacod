import type { Metadata } from "next";
import { Link } from "@/components/shared/shop-link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight, LayoutGrid, ScrollText } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import { PageContainer, SectionContainer } from "@/components/layout/page-container";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CatalogBrowser } from "@/components/shared/catalog-browser";
import { toCardItems } from "@/lib/catalog-card";
import { SeoContent } from "@/components/shared/seo-content";
import { getBrandBySlugRepo, getCategories } from "@/server/data";
import { listProducts } from "@/server/repos/catalog";
import { ORIGIN_LINES } from "@/lib/catalog-origin";
import { breadcrumbJsonLd, canonical, itemListJsonLd, JsonLd, metaDescription, siteUrl } from "@/lib/seo";
import type { Brand } from "@/types";

/** ISR (catalog) — prerender on first request against the real D1/KV
 *  binding (NOT the CI build DB), then revalidate every 300s via the
 *  OpenNext R2 incremental cache. Cached views serve with ZERO D1/KV
 *  reads — what keeps busy pages inside the Workers CPU budget. Admin
 *  writes call revalidatePath so edits surface without the window. */
export const revalidate = 300;

interface BrandPageProps {
  params: Promise<{ slug: string }>;
}

// ISR on-demand: generateStaticParams returns an empty set so NOTHING is
// prerendered at build time — a build-time slug enumeration would read the
// CI runner's empty db/tereacod.db AND race the parallel page-data workers
// (the historical "database is locked" build failure). With dynamicParams =
// true (default) + revalidate above, every brand slug is generated on FIRST
// request against the real D1 binding and cached in the OpenNext R2
// incremental cache for the revalidate window.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: BrandPageProps): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getBrandBySlugRepo(slug);
  // Unknown slug: the body raises notFound() (real 404 status under the
  // (site) loading boundary — metadata-level notFound would flush a 200
  // soft-404). Metadata degrades to a noindex block for the 404 shell.
  if (!brand) {
    return {
      title: "Page not found",
      robots: { index: false, follow: false },
    };
  }
  // The page body below reads the shelf's own server-counted total
  // (listProducts pagination meta) — the title deliberately does NOT
  // carry a stock count (counts churn with every audit pass), and the
  // description is composed from the brand copy, sentence-truncated to
  // the SERP budget (was 275+ chars with a stray double period where the
  // tagline already ended in ".").
  const title = `${brand.name} — Buy Online in UAE`;
  const description = metaDescription(
    `${brand.name} — ${brand.tagline} ${brand.blurb} Authenticity-checked stock, AED pricing, UAE-wide delivery from Dubai.`
  );
  return {
    title,
    description,
    keywords: [`${brand.name} UAE`, `${brand.name} Dubai`, `buy ${brand.name} online`, "terea delivery uae", "terea cash on delivery"],
    ...canonical(`/brand/${brand.slug}`),
    // Shallow-merge replaces the layout OG object — restate the fallback art.
    openGraph: {
      title,
      description,
      url: siteUrl(`/brand/${brand.slug}`),
      type: "website",
      siteName: "TereaCOD",
      locale: "en_AE",
      images: [{ url: siteUrl("/og-image.jpg"), width: 1200, height: 630, alt: `TereaCOD — ${brand.name} UAE` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [siteUrl("/og-image.jpg")],
    },
  };
}

const chipClass =
  "inline-flex min-h-9 items-center rounded-full border border-line bg-elevated/40 px-3.5 text-[0.8rem] text-muted-foreground";

/** Sky-palette accent per brand channel — mirrors the design tokens in
 *  globals.css (--violet #1e6ba3, --ice #20718f, --magenta #9c5f6d) so
 *  headings and dots stay AA-readable on white. The shared BrandCard map
 *  is intentionally not used here; it still carries legacy values. */
const BRAND_ACCENT_SKY: Record<Brand["accent"], string> = {
  violet: "#1e6ba3",
  ice: "#20718f",
  magenta: "#9c5f6d",
};

export default async function BrandPage({ params }: BrandPageProps) {
  const { slug } = await params;
  // Server data facade — brand record and its featured-first catalog items.
  const brand = await getBrandBySlugRepo(slug);
  if (!brand) notFound();

  const accent = BRAND_ACCENT_SKY[brand.accent];
  // FIRST 16 server-rendered (one brand-scoped catalog query, cached 10s);
  // the CatalogBrowser fetches later batches on demand. The former
  // getBrandItems() hydrated up to 48 products per request up front.
  const shelf = await listProducts({ brandSlug: slug, page: 1, pageSize: 16 });
  const items = shelf.items;
  // Category chip row data — every category renders; each chip opens its
  // collection shelf with THIS brand carried along (?brand=), so the
  // category-wise filter keeps the brand context exactly like the
  // origin-line chips keep theirs.
  const categories = await getCategories();

  return (
    <PageContainer width="default" className="pb-16 sm:pb-24">
      {/* BreadcrumbList + ItemList rich results mirror the visible trail. */}
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { label: "Home", href: "/" },
            { label: "Brands", href: "/brand" },
            { label: brand.name },
          ]),
          itemListJsonLd(items, `${brand.name} — TereaCOD UAE`),
        ]}
      />
      <div className="pt-6">
        <Breadcrumbs
          items={[{ label: "Home", href: "/" }, { label: "Brands", href: "/brand" }, { label: brand.name }]}
        />
      </div>

      {/* Hero band */}
      <section className="relative">
        <div className="relative z-10 flex flex-col gap-5 pt-10 sm:pt-14">
          <p className="flex items-center gap-3 text-label font-medium uppercase tracking-[0.22em] text-violet-soft">
            <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: accent }} />
            Stocked by TereaCOD
          </p>
          <h1 className="flex max-w-3xl flex-wrap items-center gap-x-5 gap-y-3 font-display text-h1 font-bold" style={{ color: accent }}>
            {brand.logo && (
              <img
                src={brand.logo}
                alt={`${brand.name} logo`}
                className="h-14 w-auto object-contain drop-shadow-[0_6px_16px_rgba(30,107,163,0.18)] sm:h-16"
              />
            )}
            {brand.name}
          </h1>
          <p className="max-w-2xl text-lead text-muted-foreground">{brand.tagline}</p>
          <ul className="flex flex-wrap items-center gap-1.5" aria-label={`${brand.name} quick facts`}>
            <li className={chipClass}>{brand.origin}</li>
            <li className={chipClass}>est. {brand.established}</li>
            <li className={chipClass}>
              {shelf.total} {shelf.total === 1 ? "product" : "products"}
            </li>
          </ul>
        </div>
      </section>

      {/* Products by brand — 16 per batch with Load more (no page numbers) */}
      <SectionContainer spacing="sm" className="pt-0">
        <RevealSection>
          <h2 className="font-display text-h2 font-semibold text-foreground">
            Products by{" "}
            <span style={{ color: accent }}>{brand.name}</span>
          </h2>
          <p className="mt-2 text-legal text-muted-foreground">
            {shelf.total} listings · authenticity-checked stock · AED pricing
          </p>
        </RevealSection>
        <div className="mt-8">
          <CatalogBrowser
            initialItems={toCardItems(items)}
            total={shelf.total}
            query={{ brand: brand.slug }}
            showOriginFilter
            originFilterContext={{ brand: brand.slug }}
            showSearch
            searchPlaceholder={`Search ${brand.name} products…`}
            showAvailability
            categories={categories.map((c) => ({ slug: c.slug, name: c.name }))}
            categoryChipContext={{ brand: brand.slug }}
            emptyTitle={`No ${brand.name} products listed yet`}
            emptyBody="This brand's regional range is being curated — check the collections in the meantime."
          />
        </div>
      </SectionContainer>

      {/* Brand story — rendered BELOW the product shelf (moved out of the
          header so the catalog leads the page and copy follows). */}
      <SectionContainer spacing="sm" className="pt-0">
        <section aria-label={`About ${brand.name}`} className="mt-16 border-t border-line pt-10">
          <div className="max-w-3xl">
            <h2 className="font-display text-h3 font-semibold text-foreground">About {brand.name}</h2>
            <p className="mt-4 text-[0.95rem] leading-relaxed text-muted-foreground">{brand.description}</p>
          </div>
        </section>
      </SectionContainer>

      {/* Below-the-fold editorial copy for the brand shelf. */}
      <SectionContainer spacing="sm" className="pt-0">
        <SeoContent
          title={`Buying ${brand.name} from TereaCOD — delivery and payment`}
          blocks={[
            {
              heading: `${brand.name} delivered UAE-wide from Dubai`,
              paragraphs: [
                `Every ${brand.name} listing on this page ships from the TereaCOD Dubai warehouse with UAE-wide delivery — Dubai, Abu Dhabi, Sharjah, Ajman, Ras Al Khaimah, Fujairah, Umm Al Quwain and Al Ain. Use the origin filter to narrow the shelf to a single TEREA sourcing line, or load more to keep browsing the full range.`,
                "Packs are factory-sealed, priced in AED with any origin-line premium shown on the listing, and dispatched the same day for orders placed before the daily cut-off. Age verification applies on delivery in line with UAE tobacco rules.",
              ],
            },
            {
              heading: "Cash on delivery or card on delivery",
              paragraphs: [
                "No prepayment is needed: pay the courier with cash or tap a card at the door. The price confirmed at checkout is the price collected on delivery — no card fees, no door-side surprises. If you need help choosing between origin lines, support is one WhatsApp message away.",
              ],
            },
          ]}
          links={ORIGIN_LINES.map((line) => ({
            label: `TEREA ${line.chipLabel} sticks`,
            href: `/origin/${line.slug}`,
            description: `The ${line.chipLabel} origin line with UAE delivery.`,
          }))}
        />
      </SectionContainer>

      {/* Bottom CTA row */}
      <SectionContainer spacing="sm">
        <RevealSection>
          <div className="grid gap-4 sm:grid-cols-2">
            <Link
              href="/collections"
              className="group flex items-center justify-between gap-3 rounded-2xl border border-line bg-elevated/50 p-5 transition-colors hover:border-violet-glow/40 sm:p-6"
            >
              <span className="flex items-center gap-3">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-foreground/[0.04]"
                  style={{ color: accent }}
                  aria-hidden="true"
                >
                  <LayoutGrid className="size-[1.1rem]" />
                </span>
                <span>
                  <span className="block font-display text-[1.05rem] font-semibold text-foreground">
                    Browse all collections
                  </span>
                  <span className="mt-0.5 block text-[0.78rem] text-muted-foreground">
                    Every product family we stock
                  </span>
                </span>
              </span>
              <ArrowRight
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
            <Link
              href="/about"
              className="group flex items-center justify-between gap-3 rounded-2xl border border-line bg-elevated/50 p-5 transition-colors hover:border-violet-glow/40 sm:p-6"
            >
              <span className="flex items-center gap-3">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-foreground/[0.04]"
                  style={{ color: accent }}
                  aria-hidden="true"
                >
                  <ScrollText className="size-[1.1rem]" />
                </span>
                <span>
                  <span className="block font-display text-[1.05rem] font-semibold text-foreground">
                    About TereaCOD
                  </span>
                  <span className="mt-0.5 block text-[0.78rem] text-muted-foreground">
                    How TereaCOD curates and checks stock
                  </span>
                </span>
              </span>
              <ArrowUpRight
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </RevealSection>
      </SectionContainer>
    </PageContainer>
  );
}
