import { cn } from "@/lib/utils";

/**
 * CountryFlag — renders the official SVG flag for a TEREA sourcing line
 * from `/public/flags/<code>.svg` (flag-icons set, ISO 3166-1 alpha-2).
 *
 * Replaces the old flag-emoji approach: emoji flags render as bare country
 * letters on Windows/Chrome and vary in weight across platforms, while
 * these SVGs are identical, crisp at every size and carry the correct
 * official colours. The thin ring + rounded corners frame the flag so it
 * reads as a chip icon on both light and dark surfaces.
 *
 * Server-safe (plain <img>, no client JS) — used on the homepage origin
 * cards, the origin filter chips, product-page chips and origin landing
 * pages. Sizes are width-driven with a locked 4:3 aspect so every flag
 * scales from an inline chip icon to the oversized card watermark with
 * one class override.
 */
export function CountryFlag({
  code,
  label,
  className,
}: {
  /** ISO 3166-1 alpha-2 code — matches ORIGIN_LINES[n].flagCode. */
  code: string;
  /** Accessible name — omit inside purely decorative (aria-hidden) wraps. */
  label?: string;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- 1-2 KB static SVGs; next/image adds no value here
    <img
      src={`/flags/${code}.svg`}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn(
        "inline-block aspect-[4/3] w-4 rounded-[3px] object-cover shadow-[0_0_0_1px_rgba(30,107,163,0.18)]",
        className
      )}
    />
  );
}
