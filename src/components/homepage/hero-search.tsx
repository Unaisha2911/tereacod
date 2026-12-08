"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Globe2, LayoutGrid, LifeBuoy, Search, Zap } from "lucide-react";
import { Link } from "@/components/shared/shop-link";

const QUICK_LINKS = [
  { href: "#origins", label: "Browse by Origin", icon: Globe2 },
  { href: "/collections/iqos-devices", label: "IQOS ILUMA Devices", icon: Zap },
  { href: "/collections", label: "All Collections", icon: LayoutGrid },
  { href: "/help", label: "Delivery Information", icon: LifeBuoy },
] as const;

/**
 * HeroSearch — the storefront search pill that overlaps the hero's bottom
 * edge (the reference design's floating search), with the quick-entry row
 * beneath it. Submitting navigates to the existing /search route with the
 * query — no new backend surface needed, the suggest API keeps working.
 */
export function HeroSearch() {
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

      <ul
        aria-label="Popular entry points"
        className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-3"
      >
        {QUICK_LINKS.map((link) => (
          <li key={link.label}>
            <Link
              href={link.href}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-4 py-2 text-[0.78rem] font-medium text-muted-foreground shadow-[0_6px_18px_-10px_rgba(30,107,163,0.35)] backdrop-blur transition-colors hover:border-violet-glow/45 hover:text-foreground"
            >
              <link.icon className="size-3.5 text-violet-soft" aria-hidden="true" />
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
