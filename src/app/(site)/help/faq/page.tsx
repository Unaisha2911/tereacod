import type { Metadata } from "next";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeading } from "@/components/layout/page-heading";
import { canonical, faqJsonLd, JsonLd } from "@/lib/seo";
import { FaqView } from "./faq-view";
import { getFaqs } from "@/server/data";

/** ISR (content) — prerender on first request against the real D1/KV
 *  binding (NOT the CI build DB), then revalidate every 600s via the
 *  OpenNext R2 incremental cache. Cached views serve with ZERO D1/KV
 *  reads — what keeps busy pages inside the Workers CPU budget. Admin
 *  writes call revalidatePath so edits surface without the window. */
export const revalidate = 600;

export const metadata: Metadata = {
  title: "TEREA FAQ — UAE Delivery, Payment & Age Rules",
  description:
    "Frequently asked questions about TEREA delivery in the UAE — stock and flavours, delivery times, payment on delivery, age verification and support.",
  ...canonical("/help/faq"),
};

export default async function FaqPage() {
  // Plain-copy each row: database drivers return null-prototype records,
  // which cannot cross the server→client component boundary as-is.
  const faqs = (await getFaqs()).map((faq) => ({ ...faq }));
  // Topic filter list in first-appearance order (the seeded dataset
  // groups its questions by topic, so this preserves the designed order).
  const categories = [...new Set(faqs.map((faq) => faq.category))];

  return (
    <PageContainer width="default" className="pb-16 sm:pb-24">
      {/* FAQPage rich result — mirrors every Q&A rendered below. */}
      <JsonLd data={faqJsonLd(faqs)} />
      <PageHeading
        eyebrow="Help centre"
        title="Frequently asked questions"
        lead="Practical answers about devices, liquids, safety, orders and your data. Search the list or filter by topic."
      />
      <FaqView faqs={faqs} categories={categories} />
    </PageContainer>
  );
}
