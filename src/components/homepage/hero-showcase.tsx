"use client";

import Image from "next/image";
import { Link } from "@/components/shared/shop-link";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { formatAED } from "@/lib/utils";
import type { CatalogCardItem } from "@/lib/catalog-card";

/**
 * HeroShowcase — the reference design's featured-product carousel:
 * three pack shots staged on a pedestal with "01 — 03" indicators and
 * prev/next arrows. Items arrive server-projected (featured catalog
 * records), so the hero never hydrates the whole catalog.
 */
export function HeroShowcase({ ITEMS }: { ITEMS: CatalogCardItem[] }) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const count = ITEMS.length;
  const active = ITEMS[index];

  const go = (direction: 1 | -1) => {
    if (count === 0) return;
    setIndex((current) => (current + direction + count) % count);
  };

  if (count === 0 || !active) {
    // Empty-catalog state — a quiet staged placeholder instead of arrows
    // pointing at nothing.
    return (
      <div className="relative mx-auto flex aspect-[4/3] w-full max-w-[30rem] items-center justify-center rounded-3xl border border-dashed border-line-strong bg-white/60 text-center text-sm text-muted-foreground">
        Featured products appear here as soon as the first drop lands.
      </div>
    );
  }

  return (
    <div className="relative mx-auto w-full max-w-[26rem] sm:max-w-[30rem]">
      {/* Stage glow + pedestal — the reference's stone plinth, redrawn in the
          sky-blue brand wash (no dark stone, no glow). */}
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-[8%] h-[74%] w-[86%] -translate-x-1/2 rounded-[3rem] bg-[radial-gradient(80%_70%_at_50%_30%,rgba(30,107,163,0.14),rgba(32,113,143,0.06)_55%,transparent_78%)]"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-[13%] left-1/2 h-10 w-[68%] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(20,33,44,0.16),transparent)] blur-md"
      />

      {/* Active slide */}
      <div className="relative aspect-[4/3.4] w-full">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active.id}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 42, rotate: 2 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, x: 0, rotate: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: -42, rotate: -2 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 flex items-center justify-center"
          >
            <Link
              href={`/products/${active.slug}`}
              aria-label={`${active.name} — view product information`}
              className="group relative block h-[78%] w-[62%]"
            >
              <div className="absolute inset-0 overflow-hidden rounded-2xl border border-line bg-white shadow-[0_28px_60px_-28px_rgba(30,107,163,0.45)] transition-transform duration-500 ease-out group-hover:scale-[1.02]">
                {active.images[0] ? (
                  <Image
                    src={active.images[0]}
                    alt={`${active.brand} ${active.name}`}
                    fill
                    priority
                    sizes="(max-width: 640px) 60vw, 320px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-meta uppercase tracking-[0.18em] text-muted-foreground">
                    {active.name}
                  </div>
                )}
              </div>
              {/* Name + price tag riding the pack — the reference's caption
                  under the hero boxes. */}
              <div className="glass-strong absolute -bottom-5 left-1/2 flex max-w-[115%] -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-full py-2 pl-4 pr-2 shadow-[0_14px_30px_-16px_rgba(30,107,163,0.5)]">
                <span className="truncate text-[0.8rem] font-semibold text-foreground">{active.name}</span>
                <span className="rounded-full bg-violet-glow/15 px-2.5 py-1 text-[0.72rem] font-semibold text-violet-soft">
                  {formatAED(active.price)}
                </span>
              </div>
            </Link>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Indicator + arrows row — "01 — 03" with the reference's round steppers. */}
      <div className="mt-10 flex items-center justify-center gap-5">
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Previous featured product"
          className="inline-flex size-9 items-center justify-center rounded-full border border-line-strong bg-white/85 text-muted-foreground transition-colors hover:border-violet-glow/55 hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
        <p className="flex items-center gap-2 text-meta font-semibold uppercase tracking-[0.22em] text-muted-foreground" aria-live="polite">
          <span className="text-foreground">{String(index + 1).padStart(2, "0")}</span>
          <span aria-hidden="true" className="h-px w-8 bg-line-strong" />
          <span>{String(count).padStart(2, "0")}</span>
        </p>
        <button
          type="button"
          onClick={() => go(1)}
          aria-label="Next featured product"
          className="inline-flex size-9 items-center justify-center rounded-full border border-line-strong bg-white/85 text-muted-foreground transition-colors hover:border-violet-glow/55 hover:text-foreground"
        >
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
