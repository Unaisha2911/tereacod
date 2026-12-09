import { Truck } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import { filsToAED } from "@/server/money";

/**
 * DUBAI SKYLINE — a flat silhouette strip along the band's bottom edge
 * (the reference's city skyline, drawn in 10% ink so it stays a whisper
 * on the light band). Static geometry, aria-hidden decoration.
 */
const SKYLINE_VIEW = "0 0 720 90";

function DubaiSkyline() {
  return (
    <svg
      viewBox={SKYLINE_VIEW}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 h-16 w-full text-[rgb(20_49_74/0.10)]"
      fill="currentColor"
    >
      <path d="M0 90 V64 h18 v-10 h8 v10 h14 v-18 h6 l2 -6 2 6 h6 v18 h20 v-12 h12 v12 h16 v-26 h4 v-14 l2 -4 2 4 v14 h4 v26 h18 v-16 h10 v16 h22 v-30 h6 v-8 h4 v8 h6 v30 h24 v-20 h14 v20 h18 v-38 h3 l1.5 -8 1.5 8 h3 v38 h2 v6 h30 v-24 h12 v24 h20 v-14 h10 v14 h26 v-32 h5 v-12 l2 -5 2 5 v12 h5 v32 h22 v-18 h12 v18 h26 v-10 h14 v10 h24 v-26 h8 v-16 l2 -6 2 6 v16 h8 v26 h20 v-14 h12 v14 h22 v-22 h10 v22 h20 v-12 h12 v12 h20 v-20 h8 v20 h30 v-16 h12 v16 h22 v-10 h14 v10 H720 V90 Z" />
    </svg>
  );
}

/**
 * FreeDeliveryStrip — the reference's delivery-promise band: truck icon,
 * the live free-delivery threshold from the store's delivery settings
 * (KV-backed, admin-configurable — falls back to AED 300) and the
 * city-skyline silhouette. One promise, one line, on a muted panel —
 * the same surface the footer's Restricted-products notice sits on.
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
          <DubaiSkyline />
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
