import type { Metadata } from "next";
import { Star } from "lucide-react";
import { Link } from "@/components/shared/shop-link";
import { notFound } from "next/navigation";
import { PageContainer } from "@/components/layout/page-container";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/layout/breadcrumbs";
import { InformationAccordion, type AccordionPanel } from "@/components/shared/information-accordion";
import { SpecificationList } from "@/components/shared/specification-list";
import { RichText, leadParagraph } from "@/components/shared/rich-text";
import { ItemGrid } from "@/components/shared/item-grid";
import { toCardItems } from "@/lib/catalog-card";
import { originChipDataForItem } from "@/lib/catalog-origin";
import { getBrands, getCategoryBySlugRepo, getProductBySlug } from "@/server/data";
import { getProductsBySlugs } from "@/server/repos/catalog";
import { breadcrumbJsonLd, canonical, faqJsonLd, JsonLd, metaDescription, productJsonLd, siteUrl } from "@/lib/seo";
import { ProductDetailShell } from "./product-detail-shell";
import { ProductSaveButton } from "./product-save-button";

/** ISR (catalog) — prerender on first request against the real D1/KV
 *  binding (NOT the CI build DB), then revalidate every 300s via the
 *  OpenNext R2 incremental cache. Cached views serve with ZERO D1/KV
 *  reads — what keeps busy pages inside the Workers CPU budget. Admin
 *  writes call revalidatePath so edits surface without the window. */
export const revalidate = 300;

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Visible customer-rating strip (owner-curated product_ratings data).
 * Doubles as the on-page evidence the Product JSON-LD aggregateRating
 * requires — markup without this visible counterpart is a rich-result
 * violation. Fractional scores render via a width-clipped fill overlay,
 * so 4.6 / 5 paints 92% of the star row without half-glyph juggling.
 */
function RatingStrip({ rating }: { rating: { value: number; count: number } }) {
  const stars = (filled: boolean) => (
    <span
      aria-hidden="true"
      className={`flex gap-0.5 ${filled ? "text-amber-500" : "text-line"}`}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className="size-3.5" fill="currentColor" strokeWidth={0} />
      ))}
    </span>
  );
  return (
    <div
      className="flex flex-wrap items-center gap-x-2.5 gap-y-1"
      role="img"
      aria-label={`Rated ${rating.value} out of 5 by ${rating.count} customers`}
    >
      <span className="relative inline-block align-middle" aria-hidden="true">
        {stars(false)}
        <span
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{ width: `${Math.min(100, Math.max(0, (rating.value / 5) * 100))}%` }}
        >
          {stars(true)}
        </span>
      </span>
      <span className="text-sm text-muted-foreground">
        <strong className="font-semibold text-foreground">{rating.value.toFixed(1)}</strong>
        {" "}/ 5 · {rating.count} customer {rating.count === 1 ? "rating" : "ratings"}
      </span>
    </div>
  );
}

// ISR on-demand: generateStaticParams returns an empty set so NOTHING is
// prerendered at build time — a build-time slug enumeration would read the
// CI runner's empty db/tereacod.db AND contend for the fresh SQLite file with
// the parallel page-data workers (the historical "database is locked" build
// failure). With dynamicParams = true (default) + revalidate above, every
// product slug is generated on FIRST request against the real D1 binding and
// cached in the OpenNext R2 incremental cache for the revalidate window.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const item = await getProductBySlug(slug);
  // Unknown slug: the page body below raises notFound() — under the (site)
  // loading boundary (Next 16.4.5) a BODY-level notFound still commits a
  // real 404 status, while a metadata-level one flushes a 200 soft-404.
  // Metadata therefore degrades to a conservative noindex block so the
  // not-found shell can never enter the index, and per-page OG stays out
  // of the 404 path entirely.
  if (!item) {
    return {
      title: "Page not found",
      robots: { index: false, follow: false },
    };
  }
  // Per-page social cards (shallow-merged over the layout defaults) — the
  // product's own name, copy and lead image, not the generic site OG art.
  const ogImages = item.images.length
    ? item.images.slice(0, 1).map((src) => ({ url: siteUrl(src), alt: item.name }))
    : [{ url: siteUrl("/og-image.jpg"), alt: `TereaCOD — ${item.name}` }];
  // SEO length discipline: title = product name + buying intent (the root
  // template appends "| TereaCOD"); description = the listing's lead
  // paragraph, sentence-truncated to the ~160-char SERP budget so long
  // admin copy can never produce an over-length tag (Ahrefs flagged every
  // product page pre-fix at 250–390 chars).
  const title = `${item.name} — Buy in UAE`;
  const description = metaDescription(leadParagraph(item.description));
  return {
    title,
    description,
    keywords: [item.name, item.brand, `${item.name} UAE`, `${item.brand} Dubai`, "buy terea online uae", "terea delivery uae"],
    ...canonical(`/products/${item.slug}`),
    openGraph: {
      title,
      description,
      url: siteUrl(`/products/${item.slug}`),
      type: "website",
      siteName: "TereaCOD",
      locale: "en_AE",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((image) => image.url),
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const item = await getProductBySlug(slug);
  if (!item) notFound();

  // Deep link ?origin=<line-slug> (card "See all origins" popup rows) is
  // resolved CLIENT-SIDE by ProductDetailShell on mount (see its useEffect),
  // not here. Reading searchParams server-side would force this whole route
  // dynamic and opt out of ISR; the page prerenders with the default variant
  // selection + full SSR HTML (SEO/JSON-LD intact), and the shell applies the
  // origin preselection after hydration.

  // Product detail badge row data. The origin chip under the price is
  // SELECTION-REACTIVE: the server precomputes a compact line-resolution
  // table (product-level Details origin + every origin variant → line),
  // and the client shell flips the chip's flag/label and /origin/<slug>
  // link the moment a different Origin pill is picked. Compact on purpose —
  // the full origin lines (SEO copy) never cross the server→client edge.
  const originChip = originChipDataForItem(item);

  const [category, brand, related] = await Promise.all([
    getCategoryBySlugRepo(item.categorySlug),
    // brandByName equivalent — resolve by (case-insensitive) brand name.
    getBrands().then((brands) =>
      brands.find((candidate) => candidate.name.toLowerCase() === item.brand.toLowerCase()) ?? null,
    ),
    // One batched IN query for ALL related slugs — the former
    // per-slug getProductBySlug map ran 1+5 queries PER related item.
    getProductsBySlugs(item.relatedSlugs ?? []),
  ]);

  const crumbs: BreadcrumbItem[] = [
    { label: "Home", href: "/" },
    { label: "Collections", href: "/collections" },
  ];
  if (category) crumbs.push({ label: category.name, href: `/collections/${category.slug}` });
  crumbs.push({ label: item.name });

  // Rich-result graphs: Product/Offer + the visible breadcrumb trail
  // (+ FAQPage when the listing carries its own questions).
  const structuredData = [
    productJsonLd(item, brand?.name),
    breadcrumbJsonLd(crumbs),
    ...(item.faqs?.length ? [faqJsonLd(item.faqs)] : []),
  ];

  const panels: AccordionPanel[] = [
    {
      id: "description",
      title: "Description",
      // RichText restores the author's formatting: blank lines become
      // paragraphs, "- " lines become bullet lists, "1. " numbered lists,
      // single breaks stay breaks (the old single <p> flattened it all).
      content: (
        <RichText
          text={item.description}
          className="space-y-3 text-[0.92rem] leading-relaxed text-muted-foreground"
        />
      ),
    },
    // Specifications render ONLY when authored — on every viewport, expanded
    // directly below the Description panel (mobile order: description → spec).
    ...(item.specs.length > 0
      ? [
          {
            id: "specifications",
            title: "Specifications",
            content: <SpecificationList groups={item.specs} panelTitle="Specifications" />,
          } satisfies AccordionPanel,
        ]
      : []),
    ...(item.faqs?.length
      ? [
          {
            id: "faqs",
            title: "Frequently asked questions",
            content: (
              <div className="space-y-5">
                {item.faqs.map((faq) => (
                  <div key={faq.question}>
                    <h4 className="font-display text-[0.92rem] font-semibold text-foreground">{faq.question}</h4>
                    <p className="mt-1.5">{faq.answer}</p>
                  </div>
                ))}
              </div>
            ),
          } satisfies AccordionPanel,
        ]
      : []),
  ];

  return (
    <div>
      <JsonLd data={structuredData} />
      <PageContainer>
        <div className="pt-4 sm:pt-6">
          <Breadcrumbs items={crumbs} />
        </div>

        <ProductDetailShell
          item={item}
          originChip={originChip}
          belowPrice={
            <p className="font-mono text-meta uppercase tracking-[0.08em] text-muted-foreground">
              SKU {item.sku}
              {item.model ? (
                <>
                  {" \u00b7 "}
                  Model {item.model}
                </>
              ) : null}
            </p>
          }
>
          {/* Brand chip + nicotine measurement — one row: the capsule on
              the left (a real link when the brand resolves in the
              directory; an inert label otherwise — never href="#"), the
              nicotine strength right beside it (was: a pill in the old
              under-price badge row). */}
            <div className="flex flex-wrap items-center gap-3">
              {brand ? (
                <Link
                  href={`/brand/${brand.slug}`}
                  aria-label={`View all ${brand.name} products`}
                  className="inline-flex items-center gap-2 self-start rounded-full border border-violet-glow/40 bg-foreground/[0.03] px-3.5 py-1.5 text-label font-medium uppercase tracking-[0.22em] text-violet-soft transition-colors hover:border-violet-glow/70"
                >
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full bg-violet-soft"
                  />
                  {item.brand}
                </Link>
              ) : (
                <span className="inline-flex items-center gap-2 self-start rounded-full border border-line bg-foreground/[0.03] px-3.5 py-1.5 text-label font-medium uppercase tracking-[0.22em] text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full bg-violet-soft"
                  />
                  {item.brand}
                </span>
              )}
              {item.nicotineStrength && (
                <span
                  className="ml-auto inline-flex items-center rounded-full border border-line px-2.5 py-1 text-[0.72rem] font-medium tracking-wide text-muted-foreground"
                  title="Nicotine content per stick"
                >
                  {item.nicotineStrength}
                </span>
              )}
            </div>
            <h1 className="pt-3 text-h1 font-bold">{item.name}</h1>
            <p className="text-lead text-muted-foreground">{item.tagline}</p>

            {/* Visible mirror of the aggregateRating in the Product JSON-LD
                above — present only for owner-rated listings. */}
            {item.rating && <RatingStrip rating={item.rating} />}

            {/* Price — rendered by ProductDetailShell so it reacts to the
                selected colour/origin options. On mobile the full spec
                sheet lives in the "Product details" accordion below,
                expanded directly under the Description panel. */}

        </ProductDetailShell>

        {/* Product details — the listing's full write-up. The intro copy
            intentionally avoids repeating the "Specifications" panel title
            (which appears as its own h3 below) so the word shows up once on
            the page, not twice. */}
        <section id="product-details" aria-labelledby="product-details-heading" className="scroll-mt-28 pt-10 sm:pt-16">
          <h2 id="product-details-heading" className="text-h2 font-bold">
            Product details
          </h2>
          <p className="max-w-2xl pt-3 text-muted-foreground">
            The full listing for {item.name} — description, buying information and everything we record for this item. Panels open by default; toggle any of them as you like.
          </p>
          <div className="pt-5 sm:pt-6">
            {/* Description and specifications (when authored) start expanded,
                on every viewport — description first, specifications directly
                below it. */}
            <InformationAccordion
              panels={panels}
              defaultOpen={[
                "description",
                ...(item.specs.length > 0 ? ["specifications"] : []),
              ]}
            />
          </div>
        </section>

        {/* Related */}
        {related.length > 0 && (
          <section aria-labelledby="related-heading" className="pb-10 pt-10 sm:pb-16 sm:pt-16">
            <h2 id="related-heading" className="text-h2 font-bold">
              Related products
            </h2>
            <p className="max-w-2xl pt-3 text-muted-foreground">
              Other products commonly viewed alongside {item.name} — from the same brand and collection.
            </p>
            <div className="pt-6 sm:pt-8">
              <ItemGrid items={toCardItems(related)} columns={4} />
            </div>
            <div className="pt-8 sm:pt-10">
              <Link
                href="/discover"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-5 text-sm text-muted-foreground transition-colors hover:border-violet-glow/50 hover:text-foreground"
              >
                Browse the full range
              </Link>
            </div>
          </section>
        )}
      </PageContainer>
    </div>
  );
}
