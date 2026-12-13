#!/usr/bin/env python3
"""
One-off tooling: add `export const revalidate = N;` to the storefront pages
that are ISR-eligible (public, anonymous, no cookies()/headers()/searchParams).

Inserts the segment-config export immediately after the top import block, only
when the file does not already declare one. Conservative: leaves a clear
comment, preserves all surrounding code, and prints exactly what it changed.
"""
from pathlib import Path

ROOT = Path("/home/z/my-project")

# (relative path, revalidate seconds, tier label for the comment)
TARGETS = [
    # Tier 1 — catalog (heavy cold-cache cost, high traffic)
    ("src/app/(site)/page.tsx", 300, "catalog"),
    ("src/app/(site)/collections/page.tsx", 300, "catalog"),
    ("src/app/(site)/collections/[slug]/page.tsx", 300, "catalog"),
    ("src/app/(site)/brand/page.tsx", 300, "catalog"),
    ("src/app/(site)/brand/[slug]/page.tsx", 300, "catalog"),
    ("src/app/(site)/discover/page.tsx", 300, "catalog"),
    ("src/app/(site)/products/[slug]/page.tsx", 300, "catalog"),
    # Tier 2 — marketing / help (low churn)
    ("src/app/(site)/about/page.tsx", 600, "content"),
    ("src/app/(site)/help/page.tsx", 600, "content"),
    ("src/app/(site)/help/faq/page.tsx", 600, "content"),
    ("src/app/(site)/contact/page.tsx", 600, "content"),
    ("src/app/(site)/compliance/page.tsx", 600, "content"),
    ("src/app/(site)/safety/page.tsx", 600, "content"),
    # Tier 3 — legal (very low churn)
    ("src/app/(site)/legal/terms/page.tsx", 3600, "legal"),
    ("src/app/(site)/legal/cookies/page.tsx", 3600, "legal"),
    ("src/app/(site)/legal/privacy/page.tsx", 3600, "legal"),
    ("src/app/(site)/legal/consumer-information/page.tsx", 3600, "legal"),
    # Maintenance shell reads settings only
    ("src/app/(site)/maintenance/page.tsx", 60, "utility"),
]


def import_block_end(lines):
    """Index of the last line of the top import block (0-based), or -1.

    Handles multi-line imports (an `import ...` spans lines until the line
    that contains the closing semicolon)."""
    last_end = -1
    i = 0
    n = len(lines)
    while i < n:
        line = lines[i]
        if line.startswith("import ") or line.startswith("import\t"):
            j = i
            while j < n and ";" not in lines[j]:
                j += 1
            last_end = j  # the line holding the closing ';'
            i = j + 1
        else:
            i += 1
    return last_end


def main():
    changed = []
    skipped = []
    missing = []
    for rel, ttl, tier in TARGETS:
        path = ROOT / rel
        if not path.exists():
            missing.append(rel)
            continue
        text = path.read_text(encoding="utf-8")
        if "export const revalidate" in text:
            skipped.append(rel)
            continue
        lines = text.splitlines(keepends=True)
        end = import_block_end(lines)
        block = (
            "\n"
            f"/** ISR ({tier}) — prerender on first request against the real D1/KV\n"
            f" *  binding (NOT the CI build DB), then revalidate every {ttl}s via the\n"
            f" *  OpenNext R2 incremental cache. Cached views serve with ZERO D1/KV\n"
            f" *  reads — what keeps busy pages inside the Workers CPU budget. Admin\n"
            f" *  writes call revalidatePath so edits surface without the window. */\n"
            f"export const revalidate = {ttl};\n"
        )
        if end >= 0:
            # Insert a blank line + the block right after the import block.
            insert_at = end + 1
            # Ensure a separating blank line if the following line isn't blank.
            new_lines = lines[:insert_at] + [block] + lines[insert_at:]
        else:
            new_lines = [block + "\n"] + lines
        path.write_text("".join(new_lines), encoding="utf-8")
        changed.append(f"{rel}  (revalidate={ttl})")
    print("=== CHANGED ===")
    for c in changed:
        print(" +", c)
    if skipped:
        print("=== SKIPPED (already has revalidate) ===")
        for s in skipped:
            print(" ~", s)
    if missing:
        print("=== MISSING ===")
        for m in missing:
            print(" !", m)
    print(f"\nchanged={len(changed)} skipped={len(skipped)} missing={len(missing)}")


if __name__ == "__main__":
    main()
