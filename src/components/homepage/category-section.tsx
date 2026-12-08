import Image from "next/image";
import { Link } from "@/components/shared/shop-link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import { NeonHeading } from "./neon-heading";
import { SectionContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/shared/empty-state";
import type { CatalogCategory } from "@/types";

/**
 * CategorySection — the reference design's "SHOP BY CATEGORY / Find What
 * You Need" band: heading rail on the left, photo category cards on the
 * right. Categories are live catalog records (name, copy, item count and
 * the media-library image the admin authored), each card linking to its
 * dedicated /collections/<slug> shelf. With an empty catalog the dead
 * section collapses to the friendly empty state instead of an empty band.
 *
 * Server component — entrance through the shared RevealSection.
 */
export function CategorySection({ CATEGORIES }: { CATEGORIES: CatalogCategory[] }) {
  if (CATEGORIES.length === 0) {
    return (
      <SectionContainer spacing="lg">
        <section aria-labelledby="categories-heading" className="relative z-10">
          <RevealSection>
            <EmptyState
              title="Collections are being curated"
              body="Our shelves are being restocked — check back shortly for the first drops."
            />
          </RevealSection>
        </section>
      </SectionContainer>
    );
  }

  return (
    <SectionContainer spacing="lg">
      <section aria-labelledby="categories-heading" className="relative z-10">
        <div className="grid gap-10 lg:grid-cols-[0.42fr_0.58fr] lg:gap-12">
          {/* Left heading rail */}
          <RevealSection className="lg:sticky lg:top-28 lg:self-start">
            <NeonHeading
              id="categories-heading"
              eyebrow="Shop by category"
              title="Find What"
              accent="You Need"
              iceAccent
            />
            <p className="mt-5 max-w-sm text-[0.95rem] leading-relaxed text-muted-foreground">
              A complete range of TEREA sticks and IQOS ILUMA essentials —
              heat-not-burn lines, devices and accessories, all stocked in the
              Dubai warehouse.
            </p>
            <Link
              href="/collections"
              className="group mt-7 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-violet-soft transition-colors hover:text-foreground"
            >
              Browse Categories
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </RevealSection>

          {/* Photo category cards */}
          <div
            className={
              CATEGORIES.length === 1
                ? "grid gap-4"
                : "grid gap-4 sm:grid-cols-2"
            }
          >
            {CATEGORIES.map((category) => (
              <Link
                key={category.id}
                href={`/collections/${category.slug}`}
                aria-label={`${category.name} — ${category.itemCount} ${category.itemCount === 1 ? "product" : "products"}`}
                className="group/card relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-[0_8px_30px_-18px_rgba(30,107,163,0.25)] transition-[border-color,box-shadow] duration-300 hover:border-violet-glow/45 hover:shadow-[0_14px_36px_-16px_rgba(30,107,163,0.3)]"
              >
                <div className="relative h-44 w-full overflow-hidden sm:h-48">
                  {category.image ? (
                    <Image
                      src={category.image}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 100vw, (min-width: 1024px) 30vw, 50vw"
                      className="object-cover transition-transform duration-700 ease-out group-hover/card:scale-[1.05]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-muted text-meta uppercase tracking-[0.18em] text-muted-foreground">
                      {category.name}
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[var(--bg-1)] via-transparent to-transparent"
                  />
                  <span className="absolute left-4 top-4 rounded-full border border-line bg-white/85 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-foreground backdrop-blur">
                    {String(category.itemCount).padStart(2, "0")} items
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold text-foreground">
                      {category.name}
                    </h3>
                    <span
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line-strong text-muted-foreground transition-[transform,border-color,color] duration-300 group-hover/card:rotate-45 group-hover/card:border-current group-hover/card:text-foreground"
                    >
                      <ArrowUpRight className="size-3.5" />
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[0.85rem] leading-relaxed text-muted-foreground">
                    {category.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </SectionContainer>
  );
}
