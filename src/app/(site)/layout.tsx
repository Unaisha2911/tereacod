import { AppShell } from "@/components/layout/app-shell";
import { AppBootstrap } from "@/components/layout/app-bootstrap";
import { getFeatureFlags } from "@/server/repos/settings";
import { getCurrentIdentity } from "@/server/auth-context";
import { hasPermission } from "@/server/rbac";

/**
 * Public-site layout — wraps every public page (including account)
 * with the AppShell: gradient backdrop, header,
 * sticky footer and mobile bottom navigation. The AppBootstrap provider
 * hydrates the client stores (auth, server cart, saved items, site
 * config) once per page load.
 *
 * Maintenance enforcement (QA audit Task 26): when the admin-toggled
 * `features.maintenance` flag is on, non-staff visitors get the offline
 * notice instead of storefront pages. Staff keep full access, and the
 * admin console lives outside this layout so it always stays reachable.
 *
 * Rendering mode: force-dynamic. Every storefront page renders on EACH
 * request against the REAL D1/KV binding (not the CI build machine's
 * db/tereacod.db), so admin/D1 edits surface immediately and there is no
 * build-time bake of empty/seed HTML.
 *
 * WHY NOT ISR (revalidate): a non-dynamic page that exports `revalidate`
 * with no `force-dynamic` is PRERENDERED AT BUILD TIME by Next.js — the
 * v4-isr attempt baked the homepage, /discover, /collections and every
 * content route against the build machine's empty local DB, and that
 * frozen empty HTML was then served from the OpenNext R2 incremental
 * cache (the "Featured products appear here as soon as the first drop
 * lands" regression). `generateStaticParams() { return [] }` only prevents
 * build-bake for DYNAMIC [slug] routes — it does nothing for non-dynamic
 * pages, which is why v4-isr's premise was wrong. force-dynamic is the
 * only reliable way to keep non-dynamic pages off the build/prerender path.
 *
 * CPU budget: the proxy.ts R2 HTML cache (HTML_SOFT_TTL_S) bounds SSR to
 * roughly one render per URL per colo per soft-TTL window — force-dynamic
 * does NOT mean one render per view. That cache (not Next.js ISR) is what
 * keeps busy views inside the Workers CPU budget and prevents the 1102
 * "Worker exceeded" errors under burst traffic.
 *
 * The maintenance branch below calls `getCurrentIdentity()` (cookies) ONLY
 * when the flag is on, so the normal path stays cacheable at the proxy
 * layer. The per-page `revalidate` exports on catalog routes are now inert
 * (force-dynamic overrides revalidate). Admin writes call revalidatePath
 * so edits surface without waiting for a window.
 */

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  // Flags gate EVERY page render. A transient KV failure must never abort
  // the whole site here — the defaults are the safe state (site online),
  // and getFeatureFlags itself is cached + retried underneath.
  let flags = { maintenance: false, checkoutEnabled: true };
  try {
    flags = await getFeatureFlags();
  } catch (error) {
    console.error(
      "[layout] feature flags unavailable — assuming site-online defaults:",
      error instanceof Error ? error.message : error
    );
  }
  if (flags.maintenance) {
    const identity = await getCurrentIdentity();
    const isStaff = identity ? hasPermission(identity.roles, "catalog.read") : false;
    if (!isStaff) {
      return (
        <AppShell>
          <main
            id="main-content"
            className="flex min-h-[70svh] flex-col items-center justify-center px-6 py-24 text-center"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
              TereaCOD
            </p>
            <h1 className="mt-4 text-3xl font-semibold text-balance md:text-4xl">
              We are briefly offline for scheduled maintenance
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
              Our store is being tuned behind the scenes. We will be back shortly —
              thank you for your patience.
            </p>
          </main>
        </AppShell>
      );
    }
  }

  return (
    <AppShell>
      <AppBootstrap>{children}</AppBootstrap>
    </AppShell>
  );
}
