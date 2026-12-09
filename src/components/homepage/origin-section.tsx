import { Link } from "@/components/shared/shop-link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import { CountryFlag } from "@/components/shared/country-flag";
import { NeonHeading } from "./neon-heading";
import { SectionContainer } from "@/components/layout/page-container";
import { ORIGIN_LINES } from "@/lib/catalog-origin";
import { cn } from "@/lib/utils";

/**
 * Alternate card washes — each origin card gets a quiet brand-tinted
 * gradient so the row reads like the reference's photo strip (each card
 * its own scene) while staying inside the sky-blue palette.
 */
const CARD_WASHES = [
  "from-[rgba(30,107,163,0.16)] to-[rgba(32,113,143,0.05)]",
  "from-[rgba(156,95,109,0.14)] to-[rgba(156,95,109,0.04)]",
  "from-[rgba(23,89,140,0.16)] to-[rgba(30,107,163,0.05)]",
  "from-[rgba(32,113,143,0.15)] to-[rgba(30,107,163,0.04)]",
  "from-[rgba(30,107,163,0.14)] to-[rgba(156,95,109,0.05)]",
  "from-[rgba(156,95,109,0.12)] to-[rgba(32,113,143,0.05)]",
  "from-[rgba(23,89,140,0.15)] to-[rgba(30,107,163,0.06)]",
] as const;

/**
 * ORIGIN SECTION — "Discover Our Origins", the reference design's country
 * card strip. Left rail carries the heading + CTA; the right side is a
 * horizontal snap-scroll strip with one card per TEREA sourcing line
 * (single source of truth: src/lib/catalog-origin.ts — the seven active
 * markets). Every card links to its dedicated crawlable landing page at
 * /origin/<slug>, and the "N products" figure is a LIVE catalog count
 * (originProductCounts, keyed by line slug — same origin matching as the
 * listing shelves, so the number always agrees with the shelf).
 *
 * Server component: the strip is native CSS scroll-snap, entrance runs
 * through the shared RevealSection — no client JS beyond motion.
 */
export function OriginSection({ COUNTS }: { COUNTS: Record<string, number> }) {
  return (
    <SectionContainer spacing="compact">
      <section id="origins" aria-labelledby="origin-heading" className="relative z-10 scroll-mt-28">
        <div className="grid gap-10 lg:grid-cols-[0.42fr_0.58fr] lg:items-end lg:gap-12">
          {/* Left heading rail — sticky on desktop like the reference layout. */}
          <RevealSection className="lg:sticky lg:top-28 lg:self-start">
            <NeonHeading
              id="origin-heading"
              eyebrow="Explore by origin"
              title="Discover Our"
              accent="Origins"
            />
            <p className="mt-5 max-w-sm text-[0.95rem] leading-relaxed text-muted-foreground">
              Authentic TEREA sticks from around the world — every sourcing
              line with its own shelf, delivery details and per-line pricing.
            </p>
            <Link
              href="/discover"
              className="group mt-7 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-violet-soft transition-colors hover:text-foreground"
            >
              Explore All Origins
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </RevealSection>

          {/* Horizontal snap strip — 7 origin cards, live counts.
              min-w-0: a grid item defaults to min-width:auto, so the
              scroll strip's intrinsic card width would blow the column
              out to its content size instead of clipping to the cell. */}
          <RevealSection delay={0.08} className="min-w-0">
            <ul
              aria-label="TEREA origin lines"
              className="-mx-4 flex max-w-full snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-3 no-scrollbar sm:gap-4 lg:mx-0 lg:px-0"
            >
              {ORIGIN_LINES.map((line, index) => {
                const count = COUNTS[line.slug] ?? 0;
                return (
                  <li key={line.slug} className="snap-start">
                    <Link
                      href={`/origin/${line.slug}`}
                      aria-label={`TEREA ${line.label} origin line — ${count} ${count === 1 ? "product" : "products"} listed`}
                      className={cn(
                        "group/card relative flex h-60 w-44 flex-col justify-between overflow-hidden rounded-2xl border border-line bg-gradient-to-b p-5 shadow-[0_8px_30px_-18px_rgba(30,107,163,0.25)] transition-[border-color,box-shadow] duration-300 hover:border-violet-glow/45 hover:shadow-[0_14px_36px_-16px_rgba(30,107,163,0.3)] sm:w-48",
                        CARD_WASHES[index % CARD_WASHES.length]
                      )}
                    >
                      {/* Oversized watermark flag — the card's scene.
                          Soft-white halo keeps low-contrast flags (Japan,
                          Indonesia) readable inside the tinted wash. */}
                      <span
                        aria-hidden="true"
                        className="absolute -right-5 -top-7 grid size-24 rotate-6 select-none place-items-center opacity-30 transition-transform duration-500 group-hover/card:scale-110"
                      >
                        <CountryFlag
                          code={line.flagCode}
                          className="w-16 rounded-lg shadow-[0_0_0_1px_rgba(30,107,163,0.22),0_10px_24px_-12px_rgba(30,107,163,0.45)]"
                        />
                      </span>

                      <span
                        aria-hidden="true"
                        className="relative flex size-8 items-center justify-center rounded-full border border-line-strong bg-white/70 text-muted-foreground backdrop-blur transition-[transform,border-color,color] duration-300 group-hover/card:rotate-45 group-hover/card:border-current group-hover/card:text-foreground"
                      >
                        <ArrowUpRight className="size-3.5" />
                      </span>

                      <div className="relative">
                        {/* Flag chip — the reference's country badge. */}
                        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-line bg-white/85 px-2.5 py-1 text-[0.7rem] font-semibold text-foreground backdrop-blur">
                          <CountryFlag
                            code={line.flagCode}
                            className="w-[1.15rem]"
                          />
                          {count} {count === 1 ? "product" : "products"}
                        </span>
                        <h3 className="font-display text-lg font-semibold leading-snug text-foreground">
                          {line.label}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-[0.78rem] leading-relaxed text-muted-foreground">
                          {line.cardBlurb}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </RevealSection>
        </div>
      </section>
    </SectionContainer>
  );
}
