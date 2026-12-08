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
 * Render the ENTIRE public site with ISR: stale after 300s, refreshed from
 * D1/KV by the next request after the window.
 *
 * WHY NOT force-dynamic ANY MORE: every per-request React render burns real
 * CPU, and this deployment runs on the Workers FREE plan whose per-request
 * CPU budget is ~10 ms — busy content pages intermittently exceeded it and
 * Cloudflare reported error 1102 ("Worker exceeded resource limits"). ISR
 * changes the economics: after a page's first render, every further view in
 * the window is served from the OpenNext incremental cache (R2) — one R2
 * read, not a React render — and it covers the client-side navigation
 * payloads too (RSC flights cache alongside the HTML). Admin edits surface
 * within ~5 minutes; the proxy.ts colo cache on top re-fills in the
 * background so the stale window is usually invisible.
 *
 * Build-time prerendering is SAFE again (the original reason for
 * force-dynamic): the local DB client auto-migrates, and
 * scripts/ensure-build-db.ts (wired into build:next) seeds a missing
 * db/tereacod.db from the committed starter catalog — a CI runner can no
 * longer bake an empty homepage. Parametric routes (/collections/*,
 * /brand/*) have no generateStaticParams, so nothing is prerendered for
 * them; their first live render populates the cache. Routes that must
 * render per-request stay that way automatically (search/origin/product
 * read searchParams; account surfaces read cookies). The maintenance check
 * below reads KV at build time — outside Workers kvGet falls back to the
 * local SQLite kv_store, and the defaults are the safe state (site online).
 */
export const revalidate = 300;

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
