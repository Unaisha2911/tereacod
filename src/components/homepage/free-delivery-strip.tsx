import { Truck } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import { filsToAED } from "@/server/money";

/**
 * FreeDeliveryStrip — the reference's delivery-promise band: truck icon,
 * the live free-delivery threshold from the store's delivery settings
 * (KV-backed, admin-configurable — falls back to AED 300). One promise,
 * one line, on a clean muted panel — the same surface the footer's
 * Restricted-products notice sits on.
 *
 * The decorative Dubai skyline silhouette that used to sit along the
 * band's bottom edge was removed per request — the panel is now a flat
 * bg-muted surface with no background image.
 *
 * Server component — entrance through the shared RevealSection.
 */
export function FreeDeliveryStrip({ THRESHOLD_FILS }: { THRESHOLD_FILS: number }) {
  const threshold = filsToAED(THRESHOLD_FILS);

  return (
    <section aria-label="Delivery promise" className="relative z-10">
      <RevealSection>
        {/* bg-muted — the footer Restricted-products surface, so the
            promise band and the compliance band read as one system. */}
        <div className="relative mx-auto w-full max-w-[88rem] overflow-hidden rounded-[2rem] border border-line bg-muted px-5 py-7 sm:rounded-[2.5rem] sm:px-10">
          <div className="relative flex flex-col items-center justify-between gap-5 text-center sm:flex-row sm:text-left">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-line bg-white text-violet-soft shadow-[0_6px_16px_-10px_rgba(23,89,140,0.45)]">
                <Truck className="size-5.5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-lg font-bold text-foreground sm:text-xl">
                  Free delivery on orders AED {threshold}+
                </p>
                <p className="mt-1 text-[0.85rem] text-muted-foreground">
                  Fast &amp; secure delivery across the UAE — cash or card on
                  delivery.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              <span className="size-1.5 rounded-full bg-violet-glow/70" aria-hidden="true" />
              1-hour dispatch from Dubai
              <span className="size-1.5 rounded-full bg-violet-glow/70" aria-hidden="true" />
              UAE-wide coverage
            </div>
          </div>
        </div>
      </RevealSection>
    </section>
  );
}
