import Image from "next/image";
import { Link } from "@/components/shared/shop-link";
import { ArrowRight, Sparkles } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import type { CatalogCardItem } from "@/lib/catalog-card";

/**
 * NewArrivalsBanner — the reference design's "NEW ARRIVALS / Explore the
 * Latest Collection" full-width banner. The copy rail carries the live
 * count of products flagged `isNew` in the catalog; the right side stages
 * up to three of those fresh pack shots as overlapping, gently floating
 * cards. With no new arrivals the image cluster steps aside and the banner
 * still renders (count chip + CTA only).
 *
 * Server component — the float runs on the shared CSS anim-float keyframes,
 * entrance on the shared RevealSection.
 */
export function NewArrivalsBanner({
  ITEMS,
  NEW_COUNT,
}: {
  ITEMS: CatalogCardItem[];
  NEW_COUNT: number;
}) {
  const staged = ITEMS.filter((item) => item.images[0]).slice(0, 3);
  const freshCount = Math.max(NEW_COUNT, ITEMS.length);

  return (
    <section aria-labelledby="new-arrivals-heading" className="relative z-10">
      <RevealSection>
        <div className="relative mx-auto w-full max-w-[88rem] overflow-hidden rounded-[2rem] border border-line bg-[linear-gradient(120deg,var(--bg-elev)_0%,#ffffff_55%,var(--bg-2)_100%)] px-5 py-8 sm:rounded-[2.5rem] sm:px-10 sm:py-12">
          {/* Quiet corner washes — flat tonal atmosphere, no glow. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(30,107,163,0.12),transparent)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 left-1/4 size-80 rounded-full bg-[radial-gradient(closest-side,rgba(156,95,109,0.08),transparent)]"
          />

          <div className="relative grid items-center gap-10 lg:grid-cols-[0.6fr_0.4fr] lg:gap-8">
            {/* Copy rail */}
            <div className="text-center lg:text-left">
              <p className="inline-flex items-center gap-2.5 rounded-full border border-violet-glow/35 bg-white/70 px-4 py-1.5 text-meta font-semibold uppercase tracking-[0.22em] text-violet-soft backdrop-blur">
                <Sparkles className="size-3.5" aria-hidden="true" />
                New Arrivals
              </p>
              <h2
                id="new-arrivals-heading"
                className="mt-5 text-h2-neon font-neon font-bold uppercase text-foreground"
              >
                Explore the <span className="text-violet-soft">Latest Collection</span>
              </h2>
              <p className="mx-auto mt-4 max-w-lg text-[0.95rem] leading-relaxed text-muted-foreground lg:mx-0">
                Fresh selections. Exceptional quality.{" "}
                {freshCount > 0 && (
                  <>
                    <span className="font-semibold text-foreground">
                      {freshCount} fresh {freshCount === 1 ? "drop" : "drops"}
                    </span>{" "}
                    just landed in the catalog.
                  </>
                )}
              </p>
              <Link
                href="/discover"
                className="group mt-7 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold uppercase tracking-[0.08em] text-primary-foreground transition-transform hover:-translate-y-0.5"
              >
                Discover New Arrivals
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>

            {/* Floating pack shots */}
            {staged.length > 0 && (
              <div className="flex items-center justify-center">
                <div className="flex items-end -space-x-8 sm:-space-x-10">
                  {staged.map((item, index) => (
                    <Link
                      key={item.id}
                      href={`/products/${item.slug}`}
                      prefetch={false}
                      aria-label={`${item.name} — view product information`}
                      className={[
                        "anim-float group relative block overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_40px_-22px_rgba(30,107,163,0.45)] transition-transform duration-500 hover:scale-[1.04]",
                        index === 0
                          ? "z-20 w-36 rotate-[-5deg] sm:w-44"
                          : index === 1
                            ? "z-10 w-32 rotate-[4deg] sm:w-40"
                            : "z-0 hidden w-28 rotate-[10deg] sm:block sm:w-36",
                      ].join(" ")}
                      style={{
                        ["--dur" as string]: `${7 + index * 1.3}s`,
                        animationDelay: `${index * -2.1}s`,
                      }}
                    >
                      <span className="relative block aspect-[4/5] w-full">
                        <Image
                          src={item.images[0]}
                          alt={`${item.brand} ${item.name}`}
                          fill
                          sizes="(max-width: 640px) 30vw, 180px"
                          className="object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      </span>
                      <span className="absolute inset-x-2 bottom-2 truncate rounded-full bg-white/90 px-2.5 py-1 text-center text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-foreground backdrop-blur">
                        {item.name}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </RevealSection>
    </section>
  );
}
