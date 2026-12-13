"use client";

import { useState, useEffect, type ReactNode } from "react";
import { ItemGallery } from "@/components/shared/item-gallery";
import { AvailabilityBadge } from "@/components/shared/status-badge";
import { ProductOrderActions } from "./product-order-actions";
import { ProductSaveButton } from "./product-save-button";
import { SelectedOriginChip } from "./selected-origin-chip";
import { initialVariantSelection, type VariantSelection } from "./variant-picker";
import {
  selectedVariants,
  variantPriceDeltaTotal,
} from "@/lib/variant-selection";
import { formatAED } from "@/lib/utils";
import { originVariantIdForSlug, type OriginChipData } from "@/lib/catalog-origin";
import type { CatalogItem } from "@/types";

/**
 * ProductDetailShell — client wrapper around the product page's two-column
 * grid. Owns the variant selection so the gallery (left column) and the
 * order actions (right column) stay in sync: picking a colour or origin
 * pill promotes that option's photo to the front of the gallery.
 *
 * The highlighted photo follows the option the visitor touched last:
 * choosing a colour/origin swaps the image, choosing a flavour keeps the
 * current photo (flavours never change how the product looks), and picking
 * a colour/origin without a photo restores the default catalog order.
 *
 * The price block is rendered HERE (not in the server children) so it can
 * react to the selection: a colour or origin option with its own price
 * delta updates the displayed price immediately. `belowPrice` receives the
 * server-rendered rows that belong under the price.
 *
 * MOBILE LAYOUT (per owner feedback): the availability badge and the
 * origin chip are pinned OVER the product photo (bottom-left /
 * bottom-right corners — the old Zoom button's spot) instead of a badge
 * row under the price, and the save-for-later control sits directly below
 * the Add-to-cart / Buy-now row. Together with tightened spacing this
 * keeps the variant pills within one short scroll of the photo, so
 * picking an origin/flavour and checking its image no longer means
 * scrolling up and down the page.
 */
export function ProductDetailShell({
  item,
  children,
  belowPrice,
  originChip,
}: {
  item: CatalogItem;
  children: ReactNode;
  /** Server-rendered rows shown under the reactive price (SKU, badges). */
  belowPrice?: ReactNode;
  /** Compact origin-line resolution table for the reactive origin chip. */
  originChip: OriginChipData;
}) {
  const [selection, setSelection] = useState<VariantSelection>(() =>
    initialVariantSelection(item.variants)
  );
  /** Photo of the last-touched colour/origin with imagery; null = default order.
   *  The ?origin= deep link counts as "touched" — its photo leads on first
   *  paint so the preselected origin is visible, not just priced.
   *  Multi-origin listings authored with per-origin photos ONLY (empty
   *  product gallery) lead with the FIRST AVAILABLE origin's photo instead
   *  of the placeholder — matching the server-side featured-image fallback
   *  in repos/catalog.ts (which normally makes this branch unreachable,
   *  but keeps the gallery correct when a cached catalog payload predates
   *  the fallback). */
  const [highlightImage, setHighlightImage] = useState<string | null>(() => {
    if (item.images.length === 0) {
      const firstOrigin = item.variants.find(
        (v) => v.type === "origin" && v.available && v.imageUrl
      );
      return firstOrigin?.imageUrl ?? null;
    }
    return null;
  });

  // ?origin=<line-slug> deep link (card "See all origins" popup rows) is
  // resolved HERE on mount, not in the server page. Reading searchParams
  // server-side would force the whole /products/[slug] route dynamic and
  // opt out of ISR; doing it client-side keeps the page prerenderable (full
  // SSR HTML for SEO/JSON-LD) while still preselecting the origin variant
  // AND promoting its photo — exactly the former server-side behaviour.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const originParam = new URLSearchParams(window.location.search).get("origin");
    if (!originParam) return;
    const id = originVariantIdForSlug(item.variants, originParam);
    if (!id) return;
    setSelection(initialVariantSelection(item.variants, id));
    const variant = item.variants.find((v) => v.id === id);
    setHighlightImage(variant?.imageUrl ?? null);
    // Apply once on mount — the deep link is a first-paint intent only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = selectedVariants(selection, item.variants);
  const priceDelta = variantPriceDeltaTotal(selected);
  const effectivePrice = item.price + priceDelta;

  const handleSelectionChange = (next: VariantSelection, changedType?: string) => {
    setSelection(next);
    // Colour, origin AND flavour all drive imagery when the variant carries
    // its own photo. Flavour is the common case for capsule/click-flip sticks
    // (e.g. TEREA Twilight Pearl) where each flavour ships its own pack art.
    // If the selected variant has no imageUrl, highlightImage clears to null
    // and the gallery falls back to the product's main image set — so a
    // flavour without bespoke art never shows a stale colour/origin photo.
    if (changedType === "color" || changedType === "origin" || changedType === "flavor") {
      const variant = item.variants.find((v) => v.id === next[changedType]);
      setHighlightImage(variant?.imageUrl ?? null);
    }
    // Capacity/nicotine never drive imagery, and re-clicking a selected
    // colour/origin/flavour re-applies its photo.
  };

  return (
    <div className="grid gap-6 pt-6 sm:gap-8 lg:grid-cols-2 lg:gap-10 lg:pt-8">
      {/* Gallery — the availability badge (bottom-left) and the selection-
          reactive origin chip (bottom-right, the old Zoom button's spot)
          are pinned OVER the main photo; the Zoom pill itself is gone. */}
      <div>
        <ItemGallery
          images={item.images}
          name={item.name}
          highlightImage={highlightImage ?? undefined}
          bottomLeft={
            <span className="inline-flex rounded-full bg-white/90 p-0.5 shadow-[0_4px_14px_-6px_rgba(30,107,163,0.35)] backdrop-blur-md">
              <AvailabilityBadge availability={item.availability} />
            </span>
          }
          bottomRight={
            <SelectedOriginChip data={originChip} selectedVariantId={selection.origin} overlay />
          }
        />
      </div>

      {/* Info column — server content, reactive price, then ordering island. */}
      <div className="flex flex-col gap-4 sm:gap-5">
        {children}

        {/* Price — follows the selected options (colour + origin deltas
            both apply). Formatted AED with optional strikethrough "was". */}
        <div className="flex flex-wrap items-baseline gap-3" aria-label={`Price ${formatAED(effectivePrice)}`}>
          <span className="font-display text-3xl font-bold tracking-tight text-foreground">
            {formatAED(effectivePrice)}
          </span>
          {item.compareAtPrice !== undefined && item.compareAtPrice - effectivePrice > 0 && (
            <>
              <span className="text-lg text-muted-foreground line-through decoration-error/60">
                {formatAED(item.compareAtPrice)}
              </span>
              <span className="rounded-full border border-success/35 bg-success/10 px-2.5 py-1 text-[0.72rem] font-semibold text-success">
                Save {formatAED(item.compareAtPrice - effectivePrice)}
              </span>
            </>
          )}
        </div>
        {belowPrice}

        {/* Ordering island — the save-for-later control renders directly
            below the Add-to-cart / Buy-now row (moved off the old under-
            price badge row, which no longer exists). The shell still owns
            it so the saved-items store stays shared with every card. */}
        <ProductOrderActions
          item={item}
          selection={selection}
          onSelectionChange={handleSelectionChange}
          belowButtons={
            <div className="flex justify-center sm:justify-start">
              <ProductSaveButton itemId={item.id} name={item.name} />
            </div>
          }
        />
      </div>
    </div>
  );
}
