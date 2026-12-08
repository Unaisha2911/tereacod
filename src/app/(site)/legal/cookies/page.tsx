import type { Metadata } from "next";
import { canonical, metaDescription } from "@/lib/seo";
import { notFound } from "next/navigation";
import { getLegalDocumentBySlug, getLegalDocuments } from "@/server/data";
import { LegalDocumentTemplate } from "@/components/legal/legal-document-template";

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
