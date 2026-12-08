/**
 * Structured product descriptions — the shared formatting layer.
 *
 * The product page renders the Description field through RichText
 * (src/components/shared/rich-text.tsx), which restores real structure:
 * blank lines → paragraphs, "- " lines → bullet lists, "1. " → numbered
 * lists. This module composes every seeded description as
 *
 *   [authored prose intro]
 *
 *   Tasting notes:            (TEREA sticks)  /  Key features:  (devices)
 *   - …
 *   - …
 *
 *   Pack & delivery:          /  Ordering & delivery:
 *   - …
 *
 * so the storefront demonstrates the rich formatting AND the copy stays
 * data-driven (origin line and tagline come from the product record).
 *
 * Used in TWO places:
 *   1. catalog-seed.ts — fresh seeds ship structured text natively.
 *   2. scripts/enrich-descriptions.ts — syncs an existing DB's
 *      descriptions to the same structured text (idempotent upsert).
 */

/** Per-slug tasting notes for the TEREA stick range (real flavour profiles). */
const TEREA_TASTING_NOTES: Record<string, string[]> = {
  "terea-amber": [
    "Smooth toasted tobacco with a mellow, rounded draw",
    "No menthol — the pure classic blend",
    "The easy everyday TEREA for all-day heating",
  ],
  "terea-black-menthol": [
    "The strongest menthol in the TEREA range",
    "Intense, freezing draw that stays cold to the last stick",
    "Dark toasted-tobacco core under the frost",
  ],
  "terea-bronze": [
    "Nutty, roasted tobacco character",
    "Aromatic bold finish with cocoa depth",
    "A fuller alternative to Amber — no menthol",
  ],
  "terea-mint": [
    "Clean, straightforward mint",
    "Fresh without the heavy frost",
    "A light toasted-tobacco base keeps the draw soft",
  ],
  "terea-purple-menthol": [
    "Berry-toned menthol from the Japan line",
    "The classic purple style — red fruit over cooling mint",
    "Balanced sweetness that never turns syrupy",
  ],
  "terea-purple-wave": [
    "Berry-fruit Wave menthol — the Swiss duty-free edition",
    "Juicy cooling with a crisp afternote",
    "Stocked across three sourcing lines — compare editions side by side",
  ],
  "terea-rich-regular": [
    "Full-bodied toasted tobacco — the deepest regular draw",
    "Robust, roasted finish with no menthol",
    "The pick for smokers stepping down from strong cigarettes",
  ],
  "terea-sienna": [
    "Deep woody tobacco with cocoa notes",
    "Dried-fruit sweetness in the finish",
    "Indonesia-line roast — aromatic and bold",
  ],
  "terea-silver": [
    "The lightest toasted tobacco in the range",
    "Subtle, refined and effortlessly smooth",
    "A gentle pick for delicate palates",
  ],
  "terea-smooth-regular": [
    "The mildest regular draw TEREA makes",
    "Gentle, easy toasted tobacco",
    "Balanced finish — no bite, no menthol",
  ],
  "terea-sun-pearl": [
    "Click-capsule Pearl — crush the ball for the burst",
    "Tropical, juicy fruit over smooth toasted tobacco",
    "A cooling afternote that builds with every stick",
  ],
  "terea-turquoise": [
    "Crisp, cooling menthol over a clean toasted-tobacco core",
    "Bright frosty draw that runs cold without burying the tobacco",
    "The all-day menthol of the Swiss duty-free line",
  ],
  "terea-twilight-pearl": [
    "Click-capsule cooling burst — the freshest Pearl of the duty-free line",
    "Berry-cool crush with a crisp edge",
    "Swiss (Duty Free) exclusive edition",
  ],
  "terea-yellow": [
    "Mellow toasted tobacco with a rounded, balanced finish",
    "Light-body classic — smooth from the first stick to the last",
    "No menthol, no capsule — pure blended tobacco",
  ],
  "terea-yugen-dimension": [
    "Dimension Series flagship — deep floral tobacco",
    "Indonesia exclusive, layered and aromatic",
    "The most distinctive TEREA edition we stock",
  ],
};

interface SeedLikeProduct {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  origin?: string;
}

/** The one structured-description builder — seed source of truth. */
export function withStructuredDescription(product: SeedLikeProduct): string {
  const intro = product.description.trim();
  if (product.category === "iqos-devices") {
    return [
      intro,
      "",
      "Key features:",
      `- ${product.tagline.replace(/\.$/, "")}`,
      "- Smartcore induction heating — no blade, no ash, no smoke.",
      "- Works exclusively with TEREA sticks — genuine heat-not-burn.",
      "",
      "Ordering & delivery:",
      "- Factory-sealed hardware, authenticity-checked before dispatch.",
      "- Cash or card on delivery, dispatched from Dubai the same day.",
    ].join("\n");
  }

  const notes = TEREA_TASTING_NOTES[product.slug] ?? [
    product.tagline.replace(/\.$/, ""),
  ];
  const originLabel = product.origin ?? "Imported";
  return [
    intro,
    "",
    "Tasting notes:",
    ...notes.map((note) => `- ${note}`),
    "",
    "Pack & delivery:",
    "- 20 factory-sealed sticks per pack, IQOS ILUMA-only compatibility.",
    `- ${originLabel} sourcing line, authenticity-checked before it reaches your door.`,
    "- Cash or card on delivery across the UAE, dispatched from Dubai.",
  ].join("\n");
}
