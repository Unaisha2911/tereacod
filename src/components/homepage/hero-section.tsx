import { Link } from "@/components/shared/shop-link";
import { BadgeCheck, Banknote, Truck, Zap } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { HeroSearch, type SearchHelper } from "./hero-search";
import { HeroShowcase } from "./hero-showcase";
import { USP_FREE_DELIVERY, USP_ONE_HOUR_DELIVERY, USP_PAYMENT } from "@/lib/usp";
import type { CatalogCardItem } from "@/lib/catalog-card";

const HERO_MICRO_LABELS = [
  USP_FREE_DELIVERY,
  USP_ONE_HOUR_DELIVERY,
  "100% authentic TEREA sticks",
  USP_PAYMENT,
];

/**
 * Feature chips floating around the product stage — the headline promises
 * as glass badges. Phones stand them down (micro-labels carry the same
 * promises under the CTAs).
 */
const HERO_FEATURE_CHIPS = [
  { label: "1-hour Dubai delivery", icon: Zap, tone: "text-violet-soft", pos: "right-[0%] top-[4%]", dur: "6.6s", delay: "0s" },
  { label: "Free delivery over AED 300", icon: Truck, tone: "text-ice", pos: "left-[-3%] top-[42%]", dur: "8s", delay: "-2.2s" },
  { label: "Cash & card on delivery", icon: Banknote, tone: "text-violet-soft", pos: "right-[-2%] top-[38%]", dur: "7.2s", delay: "-4.1s" },
  { label: "100% authentic stock", icon: BadgeCheck, tone: "text-ice", pos: "left-[-2%] top-[60%]", dur: "9s", delay: "-1.4s" },
] as const;

/**
 * HeroSection — the reference storefront's opener, redrawn in the TereaCOD
 * sky-blue brand system:
 *   eyebrow badge → "Instant Terea Delivery in UAE" display headline → lead
 *   → CTAs → featured-product stage (HeroShowcase carousel, items from the
 *   live catalog) → the floating search pill with quick-entry links
 *   overlapping the hero's rounded bottom edge.
 *
 * PERF MODEL (unchanged): copy column keeps its CSS-only hero-rise
 * entrance so the LCP headline paints within ~one frame of first paint —
 * no hydration dependency.
 */
export function HeroSection({
  FEATURED_ITEMS,
  SEARCH_HELPERS = [],
}: {
  FEATURED_ITEMS: CatalogCardItem[];
  /** Dynamic helper chips under the search pill — the most-stocked
   *  brands/collections by product count (server-computed). */
  SEARCH_HELPERS?: SearchHelper[];
}) {
  return (
    <section aria-labelledby="hero-heading" className="relative -mt-16">
      {/* Sky wash stage with the rounded bottom edge the search pill overlaps. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 bottom-8 overflow-hidden rounded-b-[2.5rem] sm:bottom-12 sm:rounded-b-[3.5rem] bg-[linear-gradient(180deg,#eaf3fb_0%,#f2f8fc_46%,var(--bg-0)_100%)]"
      >
        <div className="absolute -left-24 top-16 size-[26rem] rounded-full bg-[radial-gradient(closest-side,rgba(30,107,163,0.10),transparent)]" />
        <div className="absolute -right-20 top-1/3 size-[30rem] rounded-full bg-[radial-gradient(closest-side,rgba(32,113,143,0.10),transparent)]" />
        <div className="absolute bottom-0 left-1/3 h-64 w-[42rem] rounded-full bg-[radial-gradient(closest-side,rgba(156,95,109,0.06),transparent)]" />
      </div>

      <PageContainer className="relative z-10 pb-2 pt-28 sm:pb-4 sm:pt-32 lg:pt-36">
        <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-8 xl:gap-12">
          {/* Copy column */}
          <div className="flex flex-col items-start">
            <p
              className="hero-rise inline-flex items-center gap-2.5 rounded-full border border-violet-glow/35 bg-foreground/10 px-4 py-1.5 text-meta font-medium uppercase tracking-[0.22em] text-muted-foreground"
              style={{ ["--d" as string]: "0s" }}
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-led-red text-led-red" />
              UAE · DUBAI WAREHOUSE · ADULTS 18+
            </p>

            {/* LCP element — first stagger slot after the badge. */}
            <h1
              id="hero-heading"
              className="hero-rise mt-7 text-hero-neon font-neon font-bold uppercase"
              style={{ ["--d" as string]: "0.08s" }}
            >
              <span className="block text-foreground">Instant Terea</span>
              <span className="block text-gradient-violet">Delivery in UAE</span>
              {/* Keyword reinforcement for crawlers — visible heading stays flat. */}
              <span className="sr-only">
                TereaCOD — TEREA delivery across the UAE. Buy authentic TEREA heated tobacco sticks for IQOS ILUMA online with cash or card on delivery.
              </span>
            </h1>

            <p
              className="hero-rise mt-6 max-w-md text-lead text-muted-foreground"
              style={{ ["--d" as string]: "0.16s" }}
            >
              Premium TEREA sticks for IQOS ILUMA — original products,
              transparent AED pricing and 1-hour delivery across Dubai, with
              cash or card on delivery.
            </p>

            <div
              className="hero-rise mt-9 flex flex-wrap items-center gap-3 sm:gap-4"
              style={{ ["--d" as string]: "0.24s" }}
            >
              <Link
                href="/discover"
                className="rounded-full bg-primary px-7 py-3.5 text-sm font-semibold uppercase tracking-[0.08em] text-primary-foreground transition-transform hover:-translate-y-0.5"
              >
                Browse Catalogue
              </Link>
              <Link
                href="#origins"
                className="rounded-full border border-violet-glow/45 bg-foreground/[0.03] px-7 py-3.5 text-sm font-medium uppercase tracking-[0.08em] text-foreground transition-colors hover:border-ice/60 hover:bg-foreground/[0.08]"
              >
                Explore Origins
              </Link>
            </div>

            {/* Phone-width reinforcement of the promises — desktop reads
                them off the feature chips around the product stage. */}
            <ul
              aria-label="TereaCOD delivery assurances"
              className="hero-rise mt-12 flex flex-wrap items-center gap-x-4 gap-y-2 text-meta uppercase tracking-widest text-muted-foreground lg:hidden"
              style={{ ["--d" as string]: "0.32s" }}
            >
              {HERO_MICRO_LABELS.map((label, i) => {
                const dotColor = ["bg-violet-soft text-violet-soft", "bg-ice text-ice", "bg-led-red text-led-red"][i % 3];
                return (
                  <li key={label} className="flex items-center gap-4">
                    {i > 0 && (
                      <span aria-hidden="true" className={`size-1 rounded-full ${dotColor}`} />
                    )}
                    <span>{label}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Feature area — featured-product carousel on the pedestal with
              orbiting promise chips. Mobile: reduced-size stage below copy. */}
          <div
            className="hero-rise relative mx-auto w-full max-w-[26rem] sm:max-w-[30rem] lg:max-w-[32rem]"
            style={{ ["--d" as string]: "0.18s" }}
          >
            <HeroShowcase ITEMS={FEATURED_ITEMS.slice(0, 3)} />

            {HERO_FEATURE_CHIPS.map((chip) => (
              <div
                key={chip.label}
                className={`anim-float absolute ${chip.pos} hidden items-center gap-2 rounded-full border border-line bg-white/85 px-4 py-2.5 text-[0.72rem] font-semibold text-foreground shadow-[0_10px_28px_-14px_rgba(30,107,163,0.35)] backdrop-blur xl:flex`}
                style={{ ["--dur" as string]: chip.dur, animationDelay: chip.delay }}
              >
                <chip.icon className={`size-3.5 shrink-0 ${chip.tone}`} aria-hidden="true" />
                {chip.label}
              </div>
            ))}
          </div>
        </div>
      </PageContainer>

      {/* Floating search pill — overlaps the hero wash's rounded bottom edge
          exactly like the reference storefront. z-20 lifts it above the wash;
          the following section carries matching top padding. */}
      <div className="relative z-20 flex justify-center px-4 pb-10 sm:pb-14">
        <HeroSearch HELPERS={SEARCH_HELPERS} />
      </div>
    </section>
  );
}
