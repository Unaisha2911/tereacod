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
  const doc = await getLegalDocumentBySlug("cookies");
  return {
    ...canonical("/legal/cookies"),
    title: doc?.title ?? "Cookie Notice",
    description: metaDescription(
      doc?.summary ??
      "The cookies TereaCOD uses to run the UAE storefront — session and cart cookies, analytics measurement and how to control them in your browser.",
    ),
  };
}

export default async function CookiesPage() {
  const [current, documents] = await Promise.all([
    getLegalDocumentBySlug("cookies"),
    getLegalDocuments(),
  ]);
  if (!current) notFound();
  const otherDocs = documents.filter((d) => d.slug !== current.slug);
  return <LegalDocumentTemplate doc={current} otherDocs={otherDocs} />;
}
