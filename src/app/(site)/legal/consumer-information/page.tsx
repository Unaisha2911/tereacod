import type { Metadata } from "next";
import { canonical, metaDescription } from "@/lib/seo";
import { notFound } from "next/navigation";
import { getLegalDocumentBySlug, getLegalDocuments } from "@/server/data";
import { LegalDocumentTemplate } from "@/components/legal/legal-document-template";

/** ISR (legal) — prerender on first request against the real D1/KV
 *  binding (NOT the CI build DB), then revalidate every 3600s via the
 *  OpenNext R2 incremental cache. Cached views serve with ZERO D1/KV
 *  reads — what keeps busy pages inside the Workers CPU budget. Admin
 *  writes call revalidatePath so edits surface without the window. */
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const doc = await getLegalDocumentBySlug("consumer-information");
  return {
    ...canonical("/legal/consumer-information"),
    title: doc?.title ?? "Consumer Information",
    description: metaDescription(
      doc?.summary ??
      "Consumer information for TereaCOD customers — nicotine health warnings, age-verification requirements, delivery coverage across the Emirates and how to contact UAE consumer protection authorities.",
    ),
  };
}

export default async function ConsumerInformationPage() {
  const [current, documents] = await Promise.all([
    getLegalDocumentBySlug("consumer-information"),
    getLegalDocuments(),
  ]);
  if (!current) notFound();
  const otherDocs = documents.filter((d) => d.slug !== current.slug);
  return <LegalDocumentTemplate doc={current} otherDocs={otherDocs} />;
}
