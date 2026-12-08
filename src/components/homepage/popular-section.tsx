"use client";

import { useRef } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "@/components/shared/shop-link";
import { ItemCard } from "@/components/shared/item-card";
import type { CatalogCardItem } from "@/lib/catalog-card";

/**
 * PopularSection — the reference design's "Most Popular Choices" band:
 * a light brand panel with the storefront copy on the left and a
 * horizontally scrollable shelf of catalog cards on the right, steered
 * by round prev/next steppers (4 cards visible on desktop).
 *
 * The shelf carries the WHOLE TEREA range (the homepage queries the
 * terea brand page at its 48-cap) — not just the featured few.
 *
 * Items arrive server-projected (listProducts featured page) — the band
 * renders live DB data and every card keeps its full quick-add / save
 * behaviour. Cards render WITHOUT any scroll-triggered entrance gating:
 * framer-motion whileInView inside an overflow-x track never fires for
 * cards clipped outside the visible edge (zero intersection with the
 * viewport clip), which left everything past the third card stuck at
 * opacity 0 — reading as "the products are missing". The shelf therefore
 * paints immediately, JS or not.
 */
export function PopularSection({
  ITEMS,
  CTA_HREF = "/brand/terea",
  CTA_LABEL = "Shop all TEREA",
}: {
  ITEMS: CatalogCardItem[];
  /** Shelf CTA — the TEREA brand page when that brand exists, /discover
   *  when the shelf fell back to the featured catalog (admin-authored
   *  catalogs may name their brands differently). */
  CTA_HREF?: string;
  CTA_LABEL?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);

  const scrollByCards = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const card = track.querySelector("[data-popular-card]");
    const step = card instanceof HTMLElement ? card.offsetWidth + 14 : 224;
    track.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  return (
    <section aria-labelledby="popular-heading" className="relative z-10">
      <div className="mx-auto w-full max-w-[88rem] overflow-hidden rounded-[2rem] border border-line bg-[linear-gradient(140deg,var(--bg-1)_0%,var(--bg-2)_55%,var(--bg-3)_115%)] px-5 py-8 shadow-[0_20px_50px_-34px_rgba(23,89,140,0.45)] sm:rounded-[2.5rem] sm:px-10 sm:py-12">
        <div className="grid gap-10 lg:grid-cols-[0.28fr_0.72fr] lg:items-center lg:gap-10">
          {/* Copy rail */}
          <div>
            <p className="flex items-center gap-3 text-label font-medium uppercase tracking-[0.24em] text-violet-soft">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-violet-glow/80" />
              The TEREA range
            </p>
            <h2
              id="popular-heading"
              className="mt-4 text-h2-neon font-neon font-bold uppercase text-foreground"
            >
              Most Popular <span className="text-violet">Choices</span>
            </h2>
            <p className="mt-4 max-w-sm text-[0.95rem] leading-relaxed text-muted-foreground">
              The complete TEREA lineup — every flavour and origin line we
              stock, customer favourites first. Priced in AED and dispatched
              the same day from Dubai.
            </p>
            <Link
              href={CTA_HREF}
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-[var(--violet)] px-6 py-3 text-sm font-semibold uppercase tracking-[0.08em] text-white transition-transform hover:-translate-y-0.5 hover:bg-[var(--violet-soft)]"
            >
              {CTA_LABEL}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Product shelf — min-w-0 keeps the snap scroller clipped to the
              grid cell (default min-width:auto would blow the column out to
              the track's intrinsic width and push the steppers off-view). */}
          {ITEMS.length > 0 ? (
            <div className="min-w-0">
              <div
                ref={trackRef}
                className="-mx-1 flex max-w-full snap-x snap-mandatory gap-3.5 overflow-x-auto px-1 pb-3 no-scrollbar"
                aria-label="Most popular TEREA products"
              >
                {ITEMS.map((item) => (
                  <div
                    key={item.id}
                    data-popular-card
                    // relative: ItemCard's absolutely-positioned save button
                    // must anchor to ITS card, not climb to the band shell.
                    className="relative w-[13.5rem] shrink-0 snap-start"
                  >
                    <ItemCard item={item} />
                  </div>
                ))}
              </div>

              <div className="mt-4 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => scrollByCards(-1)}
                  aria-label="Scroll popular products backwards"
                  className="inline-flex size-10 items-center justify-center rounded-full border border-line-strong bg-white/70 text-muted-foreground transition-colors hover:border-violet-glow/45 hover:text-foreground"
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollByCards(1)}
                  aria-label="Scroll popular products forwards"
                  className="inline-flex size-10 items-center justify-center rounded-full border border-line-strong bg-white/70 text-muted-foreground transition-colors hover:border-violet-glow/45 hover:text-foreground"
                >
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-line-strong bg-white/60 px-5 py-8 text-center text-sm text-muted-foreground">
              Bestsellers appear here as soon as the first drop lands.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
