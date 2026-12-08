"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Well-known brand logos shipped as static assets. The DB-driven logo
 * comes from media_assets (brands.logo_media_id) — but admin-authored
 * catalogs (the deployed project's own database) may have NO media rows
 * at all, which used to leave every brand card on the wordmark fallback.
 * Brands whose name matches one of these keys get their static artwork
 * automatically; anything else falls back to the styled wordmark.
 */
const WELL_KNOWN_LOGOS: Record<string, string> = {
  terea: "/brands/terea.svg",
  iqos: "/brands/iqos.svg",
};

const normalizeBrandKey = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");

/**
 * BrandLogo — brand logo with automatic fallbacks.
 *
 * Resolution order: the DB media URL → the well-known static logo for
 * that brand (when one exists) → the styled brand wordmark. If the image
 * fails to load in a given environment (missing media row, cold media
 * sync, 404), the component swaps to the next step — brand cards NEVER
 * render an empty plate or a broken-image icon.
 */
export function BrandLogo({
  name,
  logo,
  logoClassName,
  wordmarkClassName,
}: {
  name: string;
  logo?: string | null;
  /** Sizing for the <img> when the logo loads. */
  logoClassName?: string;
  /** Sizing for the wordmark fallback. */
  wordmarkClassName?: string;
}) {
  const [broken, setBroken] = useState(false);
  const src = logo || WELL_KNOWN_LOGOS[normalizeBrandKey(name)] || null;

  if (!src || broken) {
    return (
      <span
        className={cn(
          "flex items-center font-neon font-bold uppercase tracking-[0.06em] text-foreground",
          wordmarkClassName
        )}
      >
        {name}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={`${name} logo`}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setBroken(true)}
      className={cn("object-contain", logoClassName)}
    />
  );
}
