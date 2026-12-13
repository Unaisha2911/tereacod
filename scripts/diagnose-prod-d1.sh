#!/usr/bin/env bash
# diagnose-prod-d1.sh — inspect the LIVE Cloudflare D1 (binding "DB") to find
# why the storefront shows empty shelves ("Featured products appear here as
# soon as the first drop lands", discover "check back soon").
#
# listProducts() returns empty when EITHER:
#   (a) the deployed worker is stale (pre-ISR, pre-catch-guard) — its 500 on
#       /collections/iqos-devices proves this, the current repo cannot 500 there; OR
#   (b) prod D1 has no PUBLISHED products (published_at IS NULL), so the base
#       WHERE clause "p.published_at IS NOT NULL" matches zero rows.
#
# This script rules (b) in or out by counting what is actually in prod D1.
# It does NOT write anything — read-only SELECTs only.
#
# Usage:
#   CLOUDFLARE_API_TOKEN=xxxx bun run diagnose:prod        # (add the script alias below)
#   bash scripts/diagnose-prod-d1.sh
#
# Requires wrangler auth: either `bunx wrangler login` (interactive) or
# CLOUDFLARE_API_TOKEN in the environment.

set -euo pipefail

cd "$(dirname "$0")/.."

if [ -z "${CLOUDFLARE_API_TOKEN:-}" ] && [ ! -f ~/.config/.wrangler/config/default.toml ]; then
  echo "⚠  No wrangler auth found. Set CLOUDFLARE_API_TOKEN or run 'bunx wrangler login' first."
  echo "   Get a token: https://dash.cloudflare.com/profile/api-tokens"
  echo "   (D1 Edit + Workers Deploy permissions on the tereacod account)."
  exit 1
fi

WR="bunx wrangler d1 execute DB --remote --json"

run() { bunx wrangler d1 execute DB --remote --json --command "$1" 2>/dev/null; }

echo "━━━ TereaCOD prod D1 diagnosis ━━━"
echo ""

echo "① Migrations applied to prod:"
run "SELECT name FROM _migrations ORDER BY name" | python3 -c "
import sys,json
try:
    d=json.load(sys.stdin); rows=d[0]['results']['rows'] if isinstance(d[0]['results'],dict) else d[0]['results']
except Exception: rows=[]
print('   ', [r[0] for r in rows] if rows else '(could not read — check wrangler auth)')
"

echo ""
echo "② Catalog counts (products / published / brands / categories):"
run "SELECT
  (SELECT COUNT(*) FROM products) AS products,
  (SELECT COUNT(*) FROM products WHERE published_at IS NOT NULL) AS published,
  (SELECT COUNT(*) FROM brands) AS brands,
  (SELECT COUNT(*) FROM categories) AS categories" | python3 -c "
import sys,json
try:
    d=json.load(sys.stdin); r=d[0]['results']['rows'][0] if isinstance(d[0]['results'],dict) else d[0]['results'][0]
    pro,pub,br,ca=r
except Exception: pro=pub=br=ca='?'
print(f'    products total : {pro}')
print(f'    published      : {pub}   ← listProducts only returns these (published_at IS NOT NULL)')
print(f'    brands         : {br}')
print(f'    categories     : {ca}')
"

echo ""
echo "③ Required tables present? (inventory, product_variants):"
run "SELECT
  (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='inventory') AS inv,
  (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='product_variants') AS pv,
  (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='product_fts') AS fts" | python3 -c "
import sys,json
try:
    d=json.load(sys.stdin); r=d[0]['results']['rows'][0] if isinstance(d[0]['results'],dict) else d[0]['results'][0]
    inv,pv,fts=r
except Exception: inv=pv=fts='?'
print(f'    inventory        : {inv} (1=present)')
print(f'    product_variants : {pv} (1=present)')
print(f'    product_fts      : {fts} (1=present)')
"

echo ""
echo "④ Sample published products (first 5):"
run "SELECT slug, name, is_featured FROM products WHERE published_at IS NOT NULL ORDER BY is_featured DESC, published_at DESC LIMIT 5" | python3 -c "
import sys,json
try:
    d=json.load(sys.stdin); rows=d[0]['results']['rows'] if isinstance(d[0]['results'],dict) else d[0]['results']
except Exception: rows=[]
if not rows:
    print('    (no published products — this is why every shelf is empty)')
else:
    for s,n,f in rows: print(f'    - {n}  (slug={s}, featured={f})')
"

echo ""
echo "━━━ Diagnosis ━━━"
echo "If ② published = 0  → prod D1 has no published products. Fix:"
echo "      bun run db:seed:export && bun run db:seed:remote"
echo "   (seeds 2 brands + 18 published TEREA/IQOS products), OR publish your"
echo "   own admin products via the admin catalog."
echo ""
echo "If ② published > 0 but shelves are still empty → the deployed worker is"
echo "   stale. Fix: bun run cf:deploy"
echo ""
echo "Always run BOTH after changes:"
echo "      bun run db:migrate:remote   (apply any pending schema migrations)"
echo "      bun run cf:deploy           (ship current ISR + catch-guard code)"
