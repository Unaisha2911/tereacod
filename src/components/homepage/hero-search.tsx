"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BadgeCheck, LayoutGrid, Search } from "lucide-react";
import { Link } from "@/components/shared/shop-link";

/** One dynamic search helper — the busiest brands/collections by product
 *  count, computed server-side from the live catalog. */
export interface SearchHelper {
  label: string;
  href: string;
  count: number;
  kind: "brand" | "category";
}

/**
 * HeroSearch — the storefront search pill that overlaps the hero's bottom
 * edge (the reference design's floating search), with the helper chip row
 * beneath it. Submitting navigates to the existing /search route with the
 * query — no new backend surface needed, the suggest API keeps working.
 *
 * The chips are DYNAMIC catalog data: the brands and collections holding
 * the MOST products right now (server-computed top-N by published count),
 * each linking to its dedicated shelf with its live count badge — so the
 * helpers re-rank themselves as the admin restocks the catalog instead of
 * hard-coding four static entry points.
 */
export function HeroSearch({ HELPERS = [] }: { HELPERS?: SearchHelper[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
    <div className="pointer-events-auto w-full max-w-3xl">
      <form
        onSubmit={onSubmit}
        role="search"
        aria-label="Search the TereaCOD catalog"
        className="glass-strong flex items-center gap-2 rounded-full p-2 pl-5 shadow-[0_18px_44px_-20px_rgba(30,107,163,0.4)]"
      >
        <Search className="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search for TEREA flavours, origins, devices…"
          aria-label="Search products"
          className="h-10 min-w-0 flex-1 bg-transparent text-[0.95rem] text-foreground outline-none placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          aria-label="Search"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105 active:scale-95"
        >
          <ArrowRight className="size-4.5" aria-hidden="true" />
        </button>
      </form>

      {HELPERS.length > 0 && (
        <ul
          aria-label="Most stocked brands and collections"
          className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3"
        >
          {HELPERS.map((helper) => (
            <li key={helper.href}>
              <Link
                href={helper.href}
                aria-label={`${helper.label} — ${helper.count} ${helper.count === 1 ? "product" : "products"}`}
                className="inline-flex min-h-9 items-center gap-2 rounded-full border border-line bg-white/80 px-4 py-1.5 text-[0.78rem] font-medium text-muted-foreground shadow-[0_6px_18px_-10px_rgba(30,107,163,0.35)] backdrop-blur transition-colors hover:border-violet-glow/45 hover:text-foreground"
              >
                {helper.kind === "brand" ? (
                  <BadgeCheck className="size-3.5 shrink-0 text-violet-soft" aria-hidden="true" />
                ) : (
                  <LayoutGrid className="size-3.5 shrink-0 text-violet-soft" aria-hidden="true" />
                )}
                {helper.label}
                <span className="rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[0.66rem] font-semibold leading-none text-muted-foreground">
                  {helper.count}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
