import { Link } from "@/components/shared/shop-link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import { SectionContainer } from "@/components/layout/page-container";
import type { CatalogCategory } from "@/types";

/** "05 ITEMS" — the reference's zero-padded item count. */
const padCount = (n: number) => (n > 0 && n < 100 ? String(n).padStart(2, "0") : String(n));

/**
 * CollectionShowcase — the "Shop the Collections" band, matching the
 * reference layout: a headline row (title left, "All collections →" pill
 * right), a short intro paragraph, then a 3-column grid of light cards.
 *
 * Each card is a LIVE category record: the zero-padded item count chip
 * (published products in that collection), a round arrow button, the
 * collection title and its one-line description — linking to the
 * crawlable /collections/<slug> shelf.
 *
 * Server component — entrance through the shared RevealSection.
 */
export function CollectionShowcase({ CATEGORIES }: { CATEGORIES: CatalogCategory[] }) {
  return (
    <SectionContainer spacing="compact">
      <section aria-labelledby="collections-heading" className="relative z-10">
        <RevealSection>
          <div className="rounded-[2rem] border border-line bg-[linear-gradient(140deg,var(--bg-1)_0%,var(--bg-2)_55%,var(--bg-3)_115%)] px-5 py-8 shadow-[0_20px_50px_-34px_rgba(30,107,163,0.45)] sm:rounded-[2.5rem] sm:px-10 sm:py-12">
            {/* Headline row — title left, index CTA right */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2
                id="collections-heading"
                className="text-h2-neon font-neon font-bold uppercase text-foreground"
              >
                Shop the <span className="text-magenta-glow">Collections</span>
              </h2>
              <Link
                href="/collections"
                className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-card px-5 py-2.5 text-[0.82rem] font-semibold text-foreground transition-colors hover:border-violet-glow/45"
              >
                All collections
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <p className="mt-4 max-w-2xl text-[0.95rem] leading-relaxed text-muted-foreground">
              From smooth toasted tobaccos to cooling menthols and click-capsule
              Pearl editions — pick a collection, compare flavour profiles and
              origin lines, and find the stick that matches how you heat.
            </p>

            {/* Collection cards */}
            {CATEGORIES.length > 0 ? (
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {CATEGORIES.map((category) => (
                  <Link
                    key={category.id}
                    href={`/collections/${category.slug}`}
                    aria-label={`${category.name} — ${category.itemCount} ${category.itemCount === 1 ? "item" : "items"}`}
                    className="group/card flex h-full flex-col rounded-2xl border border-line bg-card p-6 shadow-[0_8px_30px_-24px_rgba(30,107,163,0.4)] transition-[border-color,box-shadow] duration-300 hover:shadow-[0_16px_40px_-24px_rgba(30,107,163,0.5)] hover:border-violet-glow/45"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[0.78rem] font-semibold uppercase tracking-[0.18em] text-violet">
                        {padCount(category.itemCount)} items
                      </span>
                      <span
                        aria-hidden="true"
                        className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line-strong text-muted-foreground transition-[transform,border-color,color] duration-300 group-hover/card:rotate-45 group-hover/card:border-current group-hover/card:text-foreground"
                      >
                        <ArrowUpRight className="size-3.5" />
                      </span>
                    </div>
                    <h3 className="mt-9 text-[1.05rem] font-bold leading-snug text-foreground">
                      {category.name}
                    </h3>
                    <p className="mt-2.5 line-clamp-3 text-[0.85rem] leading-relaxed text-muted-foreground">
                      {category.description}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-8 rounded-2xl border border-dashed border-line-strong bg-card/60 px-4 py-6 text-center text-sm text-muted-foreground">
                Collections appear here as soon as the first shelf is stocked.
              </p>
            )}
          </div>
        </RevealSection>
      </section>
    </SectionContainer>
  );
}
