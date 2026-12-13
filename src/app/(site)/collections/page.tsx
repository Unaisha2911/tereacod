import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { NeonHeading } from "@/components/homepage/neon-heading";
import { CategoryCard } from "@/components/shared/category-card";
import { getCategories, getPublishedProductCount } from "@/server/data";
import { canonical } from "@/lib/seo";

/** ISR (catalog) — prerender on first request against the real D1/KV
 *  binding (NOT the CI build DB), then revalidate every 300s via the
 *  OpenNext R2 incremental cache. Cached views serve with ZERO D1/KV
 *  reads — what keeps busy pages inside the Workers CPU budget. Admin
 *  writes call revalidatePath so edits surface without the window. */
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Shop Collections — TEREA & IQOS Devices",
  description:
    "Shop TereaCOD by collection — TEREA heat-not-burn sticks and IQOS ILUMA devices, all origin lines, AED pricing, UAE-wide delivery, cash or card on delivery.",
  ...canonical("/collections"),
  openGraph: {
    title: "Shop Collections — TEREA & IQOS Devices",
    description:
      "Shop TereaCOD by collection — heat-not-burn tobacco sticks and IQOS devices across all seven origin lines, delivered UAE-wide.",
    url: "/collections",
    siteName: "TereaCOD",
    type: "website",
    locale: "en_AE",
    images: [{ url: "/collections/terea-sticks-collection.jpg", width: 1344, height: 768, alt: "TEREA sticks collections at TereaCOD UAE" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Shop Heat-Not-Burn Collections — IQOS ILUMA Tobacco Sticks",
    images: ["/collections/terea-sticks-collection.jpg"],
  },
};

/** Collections — index of browsable category shelves. */
export default async function CollectionsPage() {
  // The shelf count in the intro copy is ONE cached COUNT query — the
  // former getProducts() hydration loaded every product (plus 5 child
  // queries) per request just to read .length (a Workers CPU/memory
  // multiplier behind the intermittent 1102s).
  const [catalogCategories, productCount] = await Promise.all([getCategories(), getPublishedProductCount()]);

  return (
    <section className="relative">
      <PageContainer className="relative z-10">
        <div className="pt-6">
          <Breadcrumbs
            items={[{ label: "Home", href: "/" }, { label: "Collections" }]}
          />
        </div>

        <h1 className="sr-only">Collections</h1>

        <div className="pb-4 pt-10 sm:pt-14">
          <NeonHeading
            eyebrow="TereaCOD"
            title="Shop the"
            accent="collections"
            iceAccent
          />
          <p className="max-w-2xl pt-5 text-lead text-muted-foreground">
            Focused collections spanning every brand we stock — heat-not-burn
            tobacco sticks and IQOS devices across all seven origin lines.
            Pick a shelf below and browse the full {productCount}-product range.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 pb-20 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
          {catalogCategories.map((category, index) => (
            <CategoryCard key={category.id} category={category} index={index} />
          ))}
        </div>
      </PageContainer>
    </section>
  );
}
