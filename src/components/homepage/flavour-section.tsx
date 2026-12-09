import { Link } from "@/components/shared/shop-link";
import { ArrowRight } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import type { FlavourFamily } from "@/server/repos/catalog";

/**
 * FlavourSection — the reference design's "FLAVOUR PROFILES / Explore
 * Flavors" band: a light brand panel whose right side carries one
 * circular swatch chip per flavour family. The chip LIST is live DB data
 * (listFlavourFamilies derives families + counts from the published
 * TEREA stick names — add a "TEREA Green" listing and a Green chip
 * appears); the swatch colour is presentational, keyed by family with a
 * brand fallback. Each chip deep-links into /search with the family name,
 * so tapping a flavour lands on its shelf.
 *
 * Server component — entrance through the shared RevealSection.
 */
export function FlavourSection({ FLAVOURS }: { FLAVOURS: FlavourFamily[] }) {
  return (
    <section aria-labelledby="flavours-heading" className="relative z-10">
      <RevealSection>
        <div className="relative mx-auto w-full max-w-[88rem] overflow-hidden rounded-[2rem] border border-line bg-[linear-gradient(135deg,var(--bg-1)_0%,var(--bg-2)_58%,var(--bg-3)_115%)] px-5 py-8 sm:rounded-[2.5rem] sm:px-10 sm:py-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-20 -bottom-24 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(30,107,163,0.08),transparent)]"
          />

          <div className="relative grid gap-10 lg:grid-cols-[0.36fr_0.64fr] lg:items-center lg:gap-12">
            {/* Copy rail */}
            <div>
              <p className="flex items-center gap-3 text-label font-medium uppercase tracking-[0.24em] text-violet-soft">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-violet-glow/80" />
                Flavour Profiles
              </p>
              <h2
                id="flavours-heading"
                className="mt-4 text-h2-neon font-neon font-bold uppercase text-foreground"
              >
                Explore <span className="text-violet">Flavours</span>
              </h2>
              <p className="mt-4 max-w-sm text-[0.95rem] leading-relaxed text-muted-foreground">
                Find your perfect taste — toasted tobaccos, cooling menthols
                and click-capsule Pearl editions across every sourcing line.
              </p>
              <Link
                href="/discover"
                className="group mt-7 inline-flex items-center gap-2 rounded-full bg-[var(--violet)] px-6 py-3 text-sm font-semibold uppercase tracking-[0.08em] text-white transition-transform hover:-translate-y-0.5 hover:bg-[var(--violet-soft)]"
              >
                View all flavours
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>

            {/* Swatch chips — a 3-per-row grid on phones (flex-wrap from
                sm:) so every phone width shows exactly three families per
                row instead of reflowing to two. */}
            {FLAVOURS.length > 0 ? (
              <ul
                aria-label="TEREA flavour families"
                className="grid grid-cols-3 items-start justify-items-center gap-x-2 gap-y-6 sm:flex sm:flex-wrap sm:justify-start sm:gap-x-8 sm:gap-y-7"
              >
                {FLAVOURS.map((flavour) => (
                  <li key={flavour.label}>
                    <Link
                      href={`/search?q=${encodeURIComponent(flavour.label)}`}
                      className="group flex w-20 max-w-full flex-col items-center gap-2 sm:w-24"
                      aria-label={`${flavour.label} flavour — ${flavour.count} ${flavour.count === 1 ? "product" : "products"}`}
                    >
                      <span className="relative inline-flex size-16 items-center justify-center rounded-full border border-line bg-white p-1.5 shadow-[0_6px_16px_-10px_rgba(23,89,140,0.45)] transition-transform duration-300 group-hover:scale-110 sm:size-[4.75rem]">
                        <span
                          aria-hidden="true"
                          className="size-full rounded-full shadow-[inset_0_-4px_10px_rgba(0,0,0,0.14),inset_0_3px_8px_rgba(255,255,255,0.4)]"
                          style={{ background: flavour.swatch }}
                        />
                      </span>
                      <span className="text-center">
                        <span className="block text-[0.78rem] font-semibold text-foreground">
                          {flavour.label}
                        </span>
                        <span className="block text-[0.62rem] uppercase tracking-[0.14em] text-muted-foreground">
                          {flavour.count} {flavour.count === 1 ? "item" : "items"}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-dashed border-line-strong bg-white/60 px-5 py-8 text-center text-sm text-muted-foreground">
                Flavour profiles appear here as soon as the first sticks land.
              </p>
            )}
          </div>
        </div>
      </RevealSection>
    </section>
  );
}
