import { Link } from "@/components/shared/shop-link";
import { ArrowRight } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import { SectionContainer } from "@/components/layout/page-container";
import type { Brand } from "@/types";

/** Per-brand hover accent — one flat tint, the brand wall's colour coding. */
const BRAND_HOVER: Record<Brand["accent"], string> = {
  violet: "hover:border-violet-glow/45",
  ice: "hover:border-ice/45",
  magenta: "hover:border-magenta-glow/45",
};

/**
 * BrandSection — the "Brand Wall" band, matching the reference layout:
 * one light panel holding a copy rail on the left and a compact
 * name/count brand grid on the right.
 *
 * Left rail: dotted eyebrow ("The brand wall"), the split headline
 * ("Authentic TEREA." + accent "One shop."), a short authenticity
 * paragraph and two pill CTAs (All brands → / Shop collections).
 *
 * Right: a 3-column grid of small cards — brand logo (DB-driven via
 * brands.logo_media_id, wordmark fallback), uppercase brand name and the
 * live published product count. Tiles are LIVE brand records, so the wall
 * grows and re-counts itself as the admin adds brands. Each card links to
 * its crawlable /brand/<slug> landing page.
 *
 * Server component — entrance through the shared RevealSection.
 */
export function BrandSection({
  BRANDS,
  ITEM_COUNTS,
}: {
  BRANDS: Brand[];
  ITEM_COUNTS: Record<string, number>;
}) {
  return (
    <SectionContainer spacing="lg">
      <section aria-labelledby="brands-heading" className="relative z-10">
        <RevealSection>
          <div className="rounded-[2rem] border border-line bg-card px-5 py-8 shadow-[0_20px_50px_-34px_rgba(30,107,163,0.45)] sm:rounded-[2.5rem] sm:px-10 sm:py-12">
            <div className="grid gap-10 lg:grid-cols-[0.42fr_0.58fr] lg:items-center lg:gap-12">
              {/* Copy rail */}
              <div>
                <p className="flex items-center gap-2.5 text-label font-medium uppercase tracking-[0.24em] text-muted-foreground">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-violet-glow/80" />
                  The brand wall
                </p>
                <h2
                  id="brands-heading"
                  className="mt-4 text-h2-neon font-neon font-bold uppercase leading-[1.05] text-foreground"
                >
                  Authentic TEREA. <span className="text-violet">One shop.</span>
                </h2>
                <p className="mt-5 max-w-md text-[0.95rem] leading-relaxed text-muted-foreground">
                  The TEREA sticks UAE adults reach for — IQOS ILUMA heat-not-burn
                  tobacco sticks stocked in one place, authenticated unit by unit
                  and priced in AED.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link
                    href="/brand"
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--violet)] px-6 py-3 text-sm font-semibold uppercase tracking-[0.08em] text-white transition-transform hover:-translate-y-0.5 hover:bg-[var(--violet-soft)]"
                  >
                    All brands
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/collections"
                    className="inline-flex items-center rounded-full border border-line-strong bg-white/70 px-6 py-3 text-sm font-semibold uppercase tracking-[0.08em] text-foreground transition-colors hover:border-violet-glow/45"
                  >
                    Shop collections
                  </Link>
                </div>
              </div>

              {/* Brand cards — compact name + count tiles, reference layout */}
              {BRANDS.length > 0 ? (
                <div
                  className={
                    BRANDS.length === 1
                      ? "grid gap-3 sm:grid-cols-2"
                      : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                  }
                >
                  {BRANDS.map((brand) => {
                    const count = ITEM_COUNTS[brand.slug] ?? 0;
                    return (
                      <Link
                        key={brand.slug}
                        href={`/brand/${brand.slug}`}
                        aria-label={`${brand.name} — ${count} ${count === 1 ? "product" : "products"} listed`}
                        className={`group/card flex h-full flex-col justify-between gap-3 rounded-2xl border border-line bg-elevated/60 px-5 py-4 transition-[border-color,box-shadow,background-color] duration-300 hover:bg-card hover:shadow-[0_14px_36px_-22px_rgba(30,107,163,0.4)] ${BRAND_HOVER[brand.accent] ?? BRAND_HOVER.violet}`}
                      >
                        {/* Logo plate — DB-driven logo, wordmark fallback so
                            the wall never breaks for a logo-less brand. The
                            seeded logos are wordmarks, so the name IS the
                            visual — no duplicate text under it. */}
                        {brand.logo ? (
                          <span className="flex h-9 items-center">
                            <img
                              src={brand.logo}
                              alt={`${brand.name} logo`}
                              loading="lazy"
                              decoding="async"
                              className="max-h-9 w-auto object-contain transition-transform duration-300 group-hover/card:scale-[1.04]"
                            />
                          </span>
                        ) : (
                          <span className="flex h-9 items-center font-neon text-lg font-bold uppercase tracking-[0.06em] text-foreground">
                            {brand.name}
                          </span>
                        )}
                        <span className="text-[0.78rem] text-muted-foreground">
                          {count} {count === 1 ? "product" : "products"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-line-strong bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                  The brand wall fills in as soon as the first lines are stocked.
                </p>
              )}
            </div>
          </div>
        </RevealSection>
      </section>
    </SectionContainer>
  );
}
