#!/usr/bin/env node
/**
 * SEO audit — crawls every URL the local dev server's sitemap exposes
 * (plus a few noindex utility routes) and reports the same signals
 * Ahrefs Site Audit flags:
 *
 *   - HTTP status (500/5xx, 3xx redirect chains)
 *   - <title> length            (flagged > 60 chars)
 *   - meta description length   (flagged > 160 chars)
 *   - meta robots               (index/noindex per route policy)
 *   - canonical link present
 *   - exactly one <h1>
 *   - JSON-LD graphs (@type list)
 *   - internal http:// links (should all be https://)
 *   - duplicate title/description across pages
 *
 * Usage: node scripts/seo-audit.mjs [origin]   (default http://localhost:3000)
 */
const origin = process.argv[2] ?? "http://localhost:3000";

const EXTRA_UTILITY_ROUTES = ["/search", "/cart", "/checkout", "/account/sign-in"];

const textOf = (html, regex) => {
  const m = html.match(regex);
  return m ? m[1].replace(/\s+/g, " ").trim() : null;
};

const parseSitemap = (xml) => {
  const urls = [];
  const locs = xml.match(/<loc>([\s\S]*?)<\/loc>/g) ?? [];
  for (const loc of locs) urls.push(loc.replace(/<\/?loc>/g, "").trim());
  return urls;
};

const auditPage = async (url) => {
  const started = Date.now();
  let status = 0;
  let html = "";
  try {
    const res = await fetch(url, { redirect: "manual", headers: { "user-agent": "seo-audit/1.0" } });
    status = res.status;
    if (res.headers.get("location")) status = `${res.status} -> ${res.headers.get("location")}`;
    html = await res.text();
  } catch (error) {
    return { url, status: `FETCH ERROR: ${error.message}`, ms: Date.now() - started };
  }
  const title = textOf(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const description = textOf(html, /<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)
    ?? textOf(html, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const robots = textOf(html, /<meta[^>]+name=["']robots["'][^>]*content=["']([^"']*)["']/i);
  const canonical = textOf(html, /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']*)["']/i);
  const h1s = html.match(/<h1[\s>]/gi)?.length ?? 0;
  const jsonLdTypes = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => {
      try {
        const parsed = JSON.parse(m[1]);
        const graphs = Array.isArray(parsed) ? parsed : [parsed];
        return graphs.map((g) => g["@type"]).join("+");
      } catch {
        return "INVALID JSON";
      }
    });
  const httpLinks = [...html.matchAll(/href=["']http:\/\/(?!localhost|127\.0\.0\.1)([^"']+)["']/gi)].map((m) => m[1]);
  return {
    url,
    status,
    ms: Date.now() - started,
    title: title ?? "(none)",
    titleLen: title?.length ?? 0,
    description: description ?? "(none)",
    descLen: description?.length ?? 0,
    robots: robots ?? "(default)",
    canonical: canonical ?? "(none)",
    h1s,
    jsonLd: jsonLdTypes,
    httpLinks: [...new Set(httpLinks)],
  };
};

const main = async () => {
  console.log(`SEO audit — origin: ${origin}\n`);
  let sitemapUrls = [];
  try {
    const res = await fetch(`${origin}/sitemap.xml`);
    sitemapUrls = parseSitemap(await res.text());
    console.log(`Sitemap: ${sitemapUrls.length} URLs`);
  } catch (error) {
    console.log(`Sitemap fetch FAILED: ${error.message}`);
  }

  const urls = [
    ...sitemapUrls,
    ...EXTRA_UTILITY_ROUTES.map((r) => `${origin}${r}`),
  ];

  const results = [];
  for (const url of urls) {
    results.push(await auditPage(url));
    process.stdout.write(".");
  }
  console.log("\n");

  const problems = [];
  const seenTitles = new Map();
  const seenDescriptions = new Map();

  for (const r of results) {
    const path = r.url.replace(origin, "") || "/";
    if (typeof r.status === "string" || r.status >= 400) {
      problems.push(`[${path}] STATUS ${r.status}`);
    }
    if (r.titleLen === 0 || r.title === "(none)") problems.push(`[${path}] TITLE missing`);
    else if (r.titleLen > 60) problems.push(`[${path}] TITLE too long (${r.titleLen}): "${r.title}"`);
    if (r.title && r.title !== "(none)") {
      const dup = seenTitles.get(r.title);
      if (dup) problems.push(`[${path}] DUPLICATE TITLE (also on ${dup}): "${r.title}"`);
      else seenTitles.set(r.title, path);
    }
    if (r.descLen === 0) problems.push(`[${path}] DESCRIPTION missing`);
    else if (r.descLen > 160) problems.push(`[${path}] DESCRIPTION too long (${r.descLen}): "${r.description.slice(0, 80)}…"`);
    if (r.description && r.description !== "(none)") {
      const dup = seenDescriptions.get(r.description);
      if (dup) problems.push(`[${path}] DUPLICATE DESCRIPTION (also on ${dup})`);
      else seenDescriptions.set(r.description, path);
    }
    if (r.h1s === 0) problems.push(`[${path}] NO H1`);
    if (r.h1s > 1) problems.push(`[${path}] MULTIPLE H1 (${r.h1s})`);
    if (r.jsonLd.length === 0) problems.push(`[${path}] NO JSON-LD`);
    for (const t of r.jsonLd) if (t.includes("INVALID")) problems.push(`[${path}] INVALID JSON-LD BLOCK`);
    for (const l of r.httpLinks) problems.push(`[${path}] INTERNAL http:// LINK: http://${l}`);
  }

  // Print the full table
  for (const r of results) {
    const path = (r.url.replace(origin, "") || "/").padEnd(34).slice(0, 34);
    const status = String(r.status).padEnd(4);
    const t = `${r.titleLen ?? "?"}`.padStart(3);
    const d = `${r.descLen ?? "?"}`.padStart(3);
    const ld = (r.jsonLd?.join(", ") ?? "").slice(0, 60);
    console.log(`${path} ${status} title:${t} desc:${d} h1:${r.h1s ?? "-"} robots:${(r.robots ?? "").padEnd(24)} ld:[${ld}]`);
  }

  console.log(`\n=== ${problems.length} PROBLEMS ===`);
  for (const p of problems) console.log(p);
  console.log(`\nCrawled ${results.length} URLs in sitemap(+utility).`);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
