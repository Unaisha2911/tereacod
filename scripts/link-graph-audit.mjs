#!/usr/bin/env node
/**
 * Internal link-graph audit — crawls every sitemap URL, extracts all
 * internal hrefs and reports:
 *   - pages with NO incoming internal links (orphans)
 *   - pages with exactly ONE incoming internal link (thin)
 *   - any internal http:// (non-HTTPS) link
 *
 * Usage: node scripts/link-graph-audit.mjs [origin]
 */
const origin = process.argv[2] ?? "http://localhost:3000";

const parseSitemap = (xml) =>
  [...(xml.match(/<loc>([\s\S]*?)<\/loc>/g) ?? [])].map((loc) =>
    loc.replace(/<\/?loc>/g, "").trim()
  );

const main = async () => {
  const sitemapRes = await fetch(`${origin}/sitemap.xml`);
  const urls = parseSitemap(await sitemapRes.text());
  const paths = new Set(urls.map((u) => new URL(u).pathname));
  // Utility routes not in the sitemap
  const extra = ["/restricted", "/session-expired", "/offline", "/maintenance", "/saved", "/search", "/cart", "/checkout", "/account/sign-in"];
  extra.forEach((p) => paths.add(p));

  const incoming = new Map(); // path -> Set of source paths
  for (const p of paths) incoming.set(p, new Set());

  let httpLinks = [];
  for (const url of urls) {
    const path = new URL(url).pathname;
    const res = await fetch(url);
    const html = await res.text();
    for (const m of html.matchAll(/href=["']([^"'#]+)["']/g)) {
      let href = m[1];
      if (href.startsWith(origin)) href = href.slice(origin.length);
      if (!href.startsWith("/")) {
        if (href.startsWith("http://")) httpLinks.push(`${path} -> ${href}`);
        continue;
      }
      const clean = href.split("?")[0];
      if (incoming.has(clean)) incoming.get(clean).add(path);
    }
    process.stdout.write(".");
  }
  console.log("\n");
  console.log("=== ORPHANS (no incoming internal links) ===");
  for (const [p, sources] of incoming) {
    if (sources.size === 0) console.log(`  ${p}`);
  }
  console.log("=== THIN (exactly one incoming link) ===");
  for (const [p, sources] of incoming) {
    if (sources.size === 1) console.log(`  ${p}  (from ${[...sources][0]})`);
  }
  console.log("=== INTERNAL http:// LINKS ===");
  if (httpLinks.length) httpLinks.forEach((l) => console.log(`  ${l}`));
  else console.log("  none");
};

main().catch((e) => { console.error(e); process.exit(1); });
