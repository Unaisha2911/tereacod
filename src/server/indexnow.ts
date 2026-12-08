/**
 * IndexNow — notify participating search engines (Bing, Yandex, Seznam,
 * Naver...) the moment an indexed URL's content changes, straight from
 * the admin mutation handlers.
 *
 * Why: Ahrefs flagged "changed pages not submitted to IndexNow" — after
 * an admin edit, crawlers had to rediscover the change organically. With
 * IndexNow the affected URL is announced within seconds of the change.
 *
 * Protocol (indexnow.org): one key per host, served at
 * https://tereacod.ae/<key>.txt (public/<key>.txt here), plus a POST of
 * the changed URL list. Cloudflare proxies the key file like any other
 * static asset; the key is PUBLIC by design (it only authorizes
 * "this URL changed" pings for this host).
 *
 * Failure NEVER blocks the mutation: every network outcome is caught,
 * the ping is fire-and-forget (void), and dev environments skip it
 * entirely (nothing to index on localhost).
 */
import { SITE_ORIGIN } from "@/lib/seo";

export const INDEXNOW_KEY = "tereacod-indexnow-94287c296781c5c9";

const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
const MAX_URLS_PER_BATCH = 10000;

/**
 * Submit site-relative paths (e.g. "/products/terea-amber") to IndexNow.
 * Absolute https URLs to other hosts are ignored; paths are resolved
 * against the production origin.
 */
export async function notifyIndexNow(paths: Array<string>): Promise<void> {
  if (process.env.NODE_ENV !== "production") return;
  const urlList = paths
    .filter(Boolean)
    .map((p) => (p.startsWith("http") ? p : `${SITE_ORIGIN}${p.startsWith("/") ? p : `/${p}`}`))
    .filter((u) => u.startsWith(SITE_ORIGIN))
    .slice(0, MAX_URLS_PER_BATCH);
  if (urlList.length === 0) return;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(SITE_ORIGIN).host,
        key: INDEXNOW_KEY,
        keyLocation: `${SITE_ORIGIN}/${INDEXNOW_KEY}.txt`,
        urlList,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    // 200 = accepted · 202 = key file not yet fetched (retry later is fine —
    // IndexNow re-fetches the key) · 422 = some URLs rejected. All benign
    // for a best-effort ping; log only unexpected statuses.
    if (!res.ok && res.status !== 202 && res.status !== 422) {
      console.warn(`[indexnow] ping returned ${res.status}`);
    }
  } catch (error) {
    console.warn("[indexnow] ping failed:", error instanceof Error ? error.message : error);
  }
}

/** Catalog-adjacent URLs whose content derives from shelf listings —
 *  notified alongside a product change so counters land with the page. */
export function shelfContextPaths(): Array<string> {
  return ["/", "/discover", "/collections", "/brand"];
}
