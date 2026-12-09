import { Link } from "@/components/shared/shop-link";
import { ArrowRight, BadgeCheck, Banknote, Headset, Zap, type LucideIcon } from "lucide-react";
import { RevealSection } from "@/components/atmosphere/reveal-section";
import { NeonHeading } from "./neon-heading";
import { SectionContainer } from "@/components/layout/page-container";

interface TrustEntry {
  title: string;
  body: string;
  icon: LucideIcon;
  tone: string;
}

const TRUST_ITEMS: TrustEntry[] = [
  {
    title: "100% Authentic Products",
    body: "Sourced through authorised channels and checked unit by unit before dispatch.",
    icon: BadgeCheck,
    tone: "bg-violet-glow/12 text-violet-soft",
  },
  {
    title: "Fast Delivery in UAE",
    body: "1-hour delivery across Dubai and UAE-wide shipping, dispatched the same day.",
    icon: Zap,
    tone: "bg-ice/12 text-ice",
  },
  {
    title: "Dedicated Support",
    body: "Real humans in Dubai, Sunday to Thursday — on WhatsApp, email or phone.",
    icon: Headset,
    tone: "bg-violet-glow/12 text-violet-soft",
  },
  {
    title: "Secure Payments",
    body: "Cash or card on delivery — you pay when your order is in your hands.",
    icon: Banknote,
    tone: "bg-ice/12 text-ice",
  },
];

/**
 * TrustSection — the reference design's "WHY TEREACOD / Your Trusted
 * Choice in the UAE" band: heading rail with the Learn More entry point
 * and the four storefront assurances as accent-badge cards. Copy aligns
 * with the global USP lines (lib/usp) so the wording never drifts from
 * cart/checkout/footer.
 *
 * Server component — entrance through the shared RevealSection.
 */
export function TrustSection() {
  return (
    <SectionContainer spacing="compact">
      <section aria-labelledby="trust-heading" className="relative z-10">
        <div className="grid gap-10 lg:grid-cols-[0.4fr_0.6fr] lg:gap-12">
          {/* Left heading rail */}
          <RevealSection className="lg:sticky lg:top-28 lg:self-start">
            <NeonHeading
              id="trust-heading"
              eyebrow="Why TereaCOD"
              title="Your Trusted"
              accent="Choice in the UAE"
            />
            <p className="mt-5 max-w-sm text-[0.95rem] leading-relaxed text-muted-foreground">
              Authentic products, competitive prices, dedicated support — the
              ordering promises behind every TereaCOD delivery.
            </p>
            <Link
              href="/about"
              className="group mt-7 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-violet-soft transition-colors hover:text-foreground"
            >
              Learn More
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </RevealSection>

          {/* Assurance cards */}
          <div className="grid gap-4 sm:grid-cols-2">
            {TRUST_ITEMS.map((entry, index) => (
              <RevealSection key={entry.title} delay={0.05 + index * 0.05}>
                <div className="flex h-full items-start gap-4 rounded-2xl border border-line bg-card p-5 shadow-[0_8px_30px_-18px_rgba(30,107,163,0.25)] transition-[border-color] duration-300 hover:border-violet-glow/40 sm:p-6">
                  <span
                    className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${entry.tone}`}
                    aria-hidden="true"
                  >
                    <entry.icon className="size-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-[1.02rem] font-semibold text-foreground">
                      {entry.title}
                    </h3>
                    <p className="mt-1.5 text-[0.84rem] leading-relaxed text-muted-foreground">
                      {entry.body}
                    </p>
                  </div>
                </div>
              </RevealSection>
            ))}
          </div>
        </div>
      </section>
    </SectionContainer>
  );
}
