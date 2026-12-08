import { Link } from "@/components/shared/shop-link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import { NeonHeading } from "./neon-heading";
import { SectionContainer } from "@/components/layout/page-container";
import type { Brand } from "@/types";

/** Flat accent per brand tint — the brand wall's colour coding, unchanged. */
const BRAND_ACCENT: Record<Brand["accent"], { text: string; chip: string; ring: string }> = {
  violet: {
    text: "text-violet-soft",
    chip: "bg-violet-glow/12 text-violet-soft",
    ring: "hover:border-violet-glow/45",
  },
  ice: {
    text: "text-ice",
    chip: "bg-ice/12 text-ice",
    ring: "hover:border-ice/45",
  },
  magenta: {
    text: "text-magenta-glow",
    chip: "bg-magenta-glow/12 text-magenta-glow",
    ring: "hover:border-magenta-glow/45",
  },
};

/**
 * BrandSection — the reference design's "TRUSTED BRANDS / Our Brands"
 * band. The tiles are LIVE brand records (name, tagline, accent) with a
 * per-brand published product count from the catalog — the wall grows and
 * re-colours itself as the admin adds brands, no copy edits needed. Each
 * tile links to its crawlable /brand/<slug> landing page.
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
        <div className="grid gap-10 lg:grid-cols-[0.42fr_0.58fr] lg:items-end lg:gap-12">
          {/* Left heading rail */}
          <RevealSection className="lg:sticky lg:top-28 lg:self-start">
            <NeonHeading
              id="brands-heading"
              eyebrow="Trusted brands"
              title="Our"
              accent="Brands"
              redAccent
            />
            <p className="mt-5 max-w-sm text-[0.95rem] leading-relaxed text-muted-foreground">
              Premium &amp; authentic — heat-not-burn hardware and sticks
              sourced through authorised channels, authenticated unit by unit.
            </p>
            <Link
              href="/brand"
              className="group mt-7 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-violet-soft transition-colors hover:text-foreground"
            >
              Explore Brands
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </RevealSection>

          {/* Brand wordmark tiles */}
          <RevealSection delay={0.08}>
            {BRANDS.length > 0 ? (
              <div
                className={
                  BRANDS.length === 1
                    ? "grid gap-4"
                    : "grid gap-4 sm:grid-cols-2"
                }
              >
                {BRANDS.map((brand) => {
                  const count = ITEM_COUNTS[brand.slug] ?? 0;
                  const accent = BRAND_ACCENT[brand.accent] ?? BRAND_ACCENT.violet;
                  return (
                    <Link
                      key={brand.slug}
                      href={`/brand/${brand.slug}`}
                      aria-label={`${brand.name} — ${count} ${count === 1 ? "product" : "products"} listed`}
                      className={`group/card flex h-full flex-col justify-between gap-6 rounded-2xl border border-line bg-card p-6 shadow-[0_8px_30px_-18px_rgba(23,68,105,0.25)] transition-[border-color,box-shadow] duration-300 hover:shadow-[0_14px_36px_-16px_rgba(23,68,105,0.3)] sm:p-7 ${accent.ring}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        {/* Brand logo plate — the reference's logo cards. The
                            logo comes from the DB (brands.logo_media_id →
                            media_assets.url); brands without one fall back
                            to the accent wordmark so the wall never breaks. */}
                        {brand.logo ? (
                          <span className="flex min-h-14 items-center rounded-xl border border-line bg-white/80 px-4 py-2.5 shadow-[0_2px_10px_-6px_rgba(23,68,105,0.25)] transition-transform duration-300 group-hover/card:scale-[1.03]">
                            <img
                              src={brand.logo}
                              alt={`${brand.name} logo`}
                              loading="lazy"
                              decoding="async"
                              className="h-9 w-auto object-contain sm:h-10"
                            />
                          </span>
                        ) : (
                          <span
                            className={`font-neon text-2xl font-bold uppercase tracking-[0.06em] sm:text-3xl ${accent.text}`}
                          >
                            {brand.name}
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line-strong text-muted-foreground transition-[transform,border-color,color] duration-300 group-hover/card:rotate-45 group-hover/card:border-current group-hover/card:text-foreground"
                        >
                          <ArrowUpRight className="size-3.5" />
                        </span>
                      </div>

                      <div>
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-[0.7rem] font-semibold uppercase tracking-[0.14em] ${accent.chip}`}
                        >
                          {count} {count === 1 ? "product" : "products"}
                        </span>
                        <p className="mt-3 line-clamp-2 text-[0.85rem] leading-relaxed text-muted-foreground">
                          {brand.tagline}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-line-strong bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                The brand wall fills in as soon as the first lines are stocked.
              </p>
            )}
          </RevealSection>
        </div>
      </section>
    </SectionContainer>
  );
}
