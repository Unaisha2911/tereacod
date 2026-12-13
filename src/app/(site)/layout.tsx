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
 * ISR, not force-dynamic. Each storefront page opts into a `revalidate`
 * window (catalog: 300s, content: 600s, legal: 3600s) — the first request
 * after a deploy renders live (against the real D1/KV binding, NOT the CI
 * build machine's empty db/tereacod.db) and bakes the HTML into the OpenNext
 * R2 incremental cache; every subsequent view in the window serves that
 * cached HTML with ZERO D1/KV reads, which is what keeps busy views inside
 * the Workers CPU budget (the per-view SSR + 38-query homepage fan-out was
 * the root cause of the 1102 "Worker exceeded" errors under burst traffic).
 *
 * The maintenance branch below calls `getCurrentIdentity()` (cookies) ONLY
 * when the flag is on, so the normal path stays ISR-cacheable and flips to
 * dynamic automatically when maintenance is toggled — exactly the desired
 * behaviour. Admin writes call revalidatePath so edits surface without
 * waiting for the window.
 */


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
