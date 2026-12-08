"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useImageRetry } from "@/hooks/use-image-retry";

/**
 * ItemGallery — product image gallery with thumbnails and an
 * accessible zoom dialog (Radix provides focus management; the
 * dialog image is labelled and closable via keyboard). The dedicated
 * "Zoom" pill button was removed for a cleaner mobile layout — tapping
 * the photo itself still opens the full-size dialog.
 *
 * `highlightImage` — per-variant photo (colour/origin). When set it is
 * promoted to the front of the list so the main image and thumbnails
 * follow the visitor's selection; clearing it restores the catalog order.
 *
 * `bottomLeft` / `bottomRight` — overlay slots pinned over the main
 * photo (e.g. the product page's availability badge and origin chip).
 * They are rendered OUTSIDE the Dialog trigger so interactive overlays
 * (links) stay valid HTML — no interactive element nests inside a button.
 *
 * Every slot renders through RetryableImage: transient load failures
 * (Worker CPU/memory bursts surface as error 1102 on the media route,
 * mobile network blips) are retried with a cache-busted URL before the
 * slot latches its "Image unavailable" state.
 */
export function ItemGallery({
  images,
  name,
  highlightImage,
  bottomLeft,
  bottomRight,
}: {
  images: string[];
  name: string;
  /** Selected variant's photo, when the product defines one. */
  highlightImage?: string;
  /** Overlay pinned to the main photo's bottom-left corner (e.g. status). */
  bottomLeft?: React.ReactNode;
  /** Overlay pinned to the main photo's bottom-right corner (e.g. origin). */
  bottomRight?: React.ReactNode;
}) {
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState<Record<number, boolean>>({});

  // Selection swaps: jump to the promoted photo (and reset stale failures).
  // Render-time state adjustment — the sanctioned alternative to a setState
  // effect, which would cascade renders.
  const [prevHighlight, setPrevHighlight] = useState(highlightImage);
  if (prevHighlight !== highlightImage) {
    setPrevHighlight(highlightImage);
    setActive(0);
    setFailed({});
  }

  const safeImages = useMemo(() => {
    const base = images.length > 0 ? images : ["/products/placeholder-missing.jpg"];
    if (!highlightImage) return base;
    return [highlightImage, ...base.filter((img) => img !== highlightImage)];
  }, [images, highlightImage]);

  const current = safeImages[Math.min(active, safeImages.length - 1)];

  const markFailed = (index: number) =>
    setFailed((f) => (f[index] ? f : { ...f, [index]: true }));

  return (
    <div className="space-y-3">
      <div className="relative">
        <Dialog.Root>
        <Dialog.Trigger asChild>
          <button
            type="button"
            className="group relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-3xl border border-line bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-glow/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            aria-label={`Zoom image: ${name}`}
          >
            {!failed[active] ? (
              <RetryableImage
                src={current}
                alt={`${name} — image ${active + 1} of ${safeImages.length}`}
                sizes="(max-width: 1024px) 100vw, 50vw"
                priority
                className="object-cover"
                onFatal={() => markFailed(active)}
              />
            ) : (
              <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
                <ImageOff className="size-8" aria-hidden="true" />
                <span className="text-meta uppercase tracking-[0.16em]">Image unavailable</span>
              </span>
            )}
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md" />
          <Dialog.Content className="fixed inset-0 z-[90] flex items-center justify-center p-4 focus:outline-none" aria-label={`${name} — zoomed image`}>
            <Dialog.Title className="sr-only">{`${name} — zoomed image`}</Dialog.Title>
            <div className="relative aspect-square w-full max-w-2xl overflow-hidden rounded-3xl border border-line-strong bg-elevated">
              {!failed[active] ? (
                <RetryableImage src={current} alt={`${name} — zoomed view`} sizes="(max-width: 768px) 100vw, 672px" className="object-cover" onFatal={() => markFailed(active)} />
              ) : (
                <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
                  <ImageOff className="size-8" aria-hidden="true" />
                </span>
              )}
            </div>
            <Dialog.Close
              aria-label="Close zoom"
              className="absolute right-5 top-5 inline-flex size-11 items-center justify-center rounded-full border border-white/30 bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {/* Corner overlays — siblings of the Dialog (never nested inside
          the trigger button): bottom-left = availability, bottom-right =
          the linked origin chip. The non-interactive holder passes clicks
          through to the zoom trigger beneath. */}
      {bottomLeft && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10">
          {bottomLeft}
        </div>
      )}
      {bottomRight && (
        <div className="absolute bottom-3 right-3 z-10">{bottomRight}</div>
      )}
      </div>
      {safeImages.length > 1 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:gap-3">
          {safeImages.map((img, i) => (
            <button
              key={`${img}-${i}`}
              type="button"
              aria-pressed={i === active}
              aria-label={`View image ${i + 1} of ${safeImages.length}`}
              onClick={() => setActive(i)}
              className={cn(
                "relative aspect-square w-16 shrink-0 overflow-hidden rounded-xl border transition-[border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-glow/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-20",
                i === active ? "border-violet-glow/70 ring-2 ring-violet-glow/30" : "border-line opacity-70 hover:opacity-100"
              )}
            >
              {!failed[i] ? (
                <RetryableImage src={img} alt="" sizes="80px" className="object-cover" onFatal={() => markFailed(i)} />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-elevated">
                  <ImageOff className="size-4 text-muted-foreground" aria-hidden="true" />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Gallery slot image with built-in retry. Renders null once every retry
 * failed and notifies the parent (via onFatal) so the fallback UI shows.
 */
function RetryableImage({
  src,
  alt,
  sizes,
  className,
  priority,
  onFatal,
}: {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
  onFatal: () => void;
}) {
  const { effectiveSrc, failed, onError } = useImageRetry(src);

  useEffect(() => {
    if (failed) onFatal();
  }, [failed, onFatal]);

  if (failed) return null;
  return (
    <Image
      key={effectiveSrc}
      src={effectiveSrc}
      alt={alt}
      fill
      priority={priority}
      sizes={sizes}
      className={className}
      onError={onError}
    />
  );
}
