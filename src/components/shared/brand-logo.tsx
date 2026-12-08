"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * BrandLogo — DB-driven brand logo with an automatic wordmark fallback.
 *
 * The logo URL comes from media_assets (brands.logo_media_id). If the
 * brand record has no logo, or the image fails to load in a given
 * environment (missing media row, cold media sync, 404), the component
 * swaps to the styled brand wordmark — brand cards NEVER render an empty
 * plate or a broken-image icon.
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

  if (!logo || broken) {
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
      src={logo}
      alt={`${name} logo`}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setBroken(true)}
      className={cn("object-contain", logoClassName)}
    />
  );
}
