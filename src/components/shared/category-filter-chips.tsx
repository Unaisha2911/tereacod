import { Link } from "@/components/shared/shop-link";
import { cn } from "@/lib/utils";

/**
 * CategoryFilterChips — LINK chip row for the catalog categories
 * (collections), the sibling of OriginFilterChips and the same row the
 * discover page renders.
 *
 * Every chip NAVIGATES to the category's dedicated shelf page
 * (/collections/<slug>) — categories are first-class pages with their own
 * URL and SEO copy, so "category-wise filtering" lands there instead of
 * narrowing the list in place. Other active filters travel along as query
 * params via `context` (?brand=…), which keeps combined faceting working
 * across pages: a brand page's "TEREA Sticks" chip opens that collection
 * pre-narrowed to the brand, and the collection shelf keeps the
 * combination clearable via its active-filter bar.
 *
 * ALL categories always render (a category is a real crawlable page, so
 * an empty one stays listed rather than vanishing). The chip for the page
 * you are already on gets the active styling + aria-current.
 *
 * Capsule spec matches the site-wide chip standard: min-h-11 (44px) ·
 * px-4 · rounded-full · text-[0.8rem] font-medium, content VERTICALLY
 * CENTERED via inline-flex items-center (the discover page's old raw
 * anchor chips pinned text to the top of the capsule).
 */
export function CategoryFilterChips({
  categories,
  activeSlug,
  context,
  ariaLabel = "Browse collections",
  className,
}: {
  /** The category records to render (slug + name minimum). */
  categories: ReadonlyArray<{ slug: string; name: string }>;
  /** Slug of the category whose page you are already on (aria-current). */
  activeSlug?: string;
  /** Other active filters carried into the collection page (?brand=…). */
  context?: Record<string, string | undefined>;
  ariaLabel?: string;
  className?: string;
}) {
  const hrefFor = (slug: string) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(context ?? {})) {
      if (value) params.set(key, value);
    }
    const qs = params.toString();
    return qs ? `/collections/${slug}?${qs}` : `/collections/${slug}`;
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0",
        className
      )}
    >
      {categories.map((category) => {
        const active = category.slug === activeSlug;
        return (
          <Link
            key={category.slug}
            href={hrefFor(category.slug)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-[0.8rem] font-medium transition-colors",
              active
                ? "border-violet-glow/50 bg-violet-glow/15 text-foreground"
                : "border-line text-muted-foreground hover:border-line-strong hover:text-foreground"
            )}
          >
            {category.name}
          </Link>
        );
      })}
    </div>
  );
}
