"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Select } from "@/components/forms/fields";
import { SORT_OPTION_LIST, type SortKey } from "@/lib/catalog-sort";
import { AVAILABILITY_OPTIONS, type AvailabilityFilter } from "@/lib/catalog-filters";
import { originCountsFor } from "@/lib/catalog-origin";
import { OriginFilterChips } from "./origin-filter-chips";
import { CategoryFilterChips } from "./category-filter-chips";
import { FilterBar } from "./admin-primitives";
import { LoadMoreGrid } from "./load-more-grid";
import { catalogService } from "@/services/catalog";
import { toCardItems } from "@/lib/catalog-card";
import type { CatalogCardItem } from "@/lib/catalog-card";

const PAGE_SIZE = 16;

/**
 * CatalogBrowser — client island for listing shelves.
 *
 * Server-rendered first batch + API-backed batches for everything after:
 * the shelf paints 16 server-rendered cards (crawlable, no first-paint
 * spinner), and every additional batch is fetched ON DEMAND — one small
 * /api/v1/catalog/products request per "Load more" click. Sort, the
 * availability filter and the optional scoped search box all re-query
 * the shelf server-side (the API combines them with the page's shelf
 * filters: collection / brand / origin). No page downloads its whole
 * shelf up front. Used by collection, origin and brand pages; discover
 * runs its own view and search accumulates server pages instead.
 */
export function CatalogBrowser({
  initialItems,
  total,
  /** Serializable shelf filter — Load-more/sort fetches reuse it. */
  query,
  showOriginFilter = false,
  /** Active sibling filters carried into the origin landing pages. */
  originFilterContext,
  showSort = true,
  /** Scoped search box over this shelf (server-side q + shelf filters). */
  showSearch = false,
  searchPlaceholder = "Search this shelf…",
  /** Availability filter capsules (All / Available / Low stock / Out). */
  showAvailability = false,
  /** Category chips row (the discover page's collection chips) — link
   *  chips to /collections/<slug>, with this shelf's category active. */
  categories,
  activeCategorySlug,
  /** Filters carried into the collection pages' combined view (?brand=…). */
  categoryChipContext,
  knownBrands,
  columns = 3,
  emptyTitle = "No items found",
  emptyBody = "Try adjusting your filters or search terms.",
  loadMoreLabel = "Load more products",
}: {
  /** First batch (server-rendered). */
  initialItems: CatalogCardItem[];
  /** Total items on this shelf (server-counted). */
  total: number;
  /** Shelf filters echoed for API fetches: collection / brand / origin / q. */
  query?: { collection?: string; brand?: string; origin?: string; q?: string };
  /** Show the origin-line link chips (collections / brands). */
  showOriginFilter?: boolean;
  /** Carried into the origin pages: { collection, brand } of this shelf. */
  originFilterContext?: { collection?: string; brand?: string };
  /** Show the sort control (default on). */
  showSort?: boolean;
  /** Show the scoped search box (collection / brand shelves). */
  showSearch?: boolean;
  searchPlaceholder?: string;
  /** Show the availability filter capsules. */
  showAvailability?: boolean;
  /** Category chip row data (slug + name; all categories render). */
  categories?: ReadonlyArray<{ slug: string; name: string }>;
  /** Slug of the category this shelf already is (aria-current on the chip). */
  activeCategorySlug?: string;
  /** Other active filters carried into the collection pages (?brand=…). */
  categoryChipContext?: Record<string, string | undefined>;
  /** Brand directory for resolving the client-side ?brand= facet's chip
   *  label (collection shelves; brand pages resolve from their own query). */
  knownBrands?: ReadonlyArray<{ slug: string; name: string }>;
  columns?: 3 | 4;
  emptyTitle?: string;
  emptyBody?: string;
  loadMoreLabel?: string;
}) {
  const [items, setItems] = useState<CatalogCardItem[]>(initialItems);
  const [totalCount, setTotalCount] = useState(total);
  const [sort, setSort] = useState<SortKey>("featured");
  const [loading, setLoading] = useState(false);
  // Client-side brand facet (?brand= in the URL — brand pages link to
  // collection shelves with their context carried along). The server page
  // renders the BASE shelf and stays ISR-cacheable; the combined
  // collection×brand view is applied HERE from the catalog API, which
  // intersects brand with the page's shelf scope. Read once on mount from
  // window.location (NOT useSearchParams — that would require a Suspense
  // boundary on every prerendered route that embeds this island).
  const [brandFacet, setBrandFacet] = useState<string | undefined>(undefined);
  // Scoped search — the input mirrors what the visitor types; `search`
  // holds the COMMITTED term that page 2+ and sort/availability batches
  // reuse (typing without submitting never desyncs the batch sequence).
  const [searchValue, setSearchValue] = useState("");
  const [search, setSearch] = useState("");
  const [availability, setAvailability] = useState<AvailabilityFilter>("all");
  // Guards against a superseded request writing stale results (sort race).
  const requestIdRef = useRef(0);
  const router = useRouter();

  // The island remounts per navigation (each server page renders a fresh
  // element), so props are stable for this component's lifetime.
  const fetchBatch = useCallback(
    async (
      page: number,
      sortKey: SortKey,
      mode: "replace" | "append",
      overrides?: { q?: string; availability?: AvailabilityFilter; brand?: string | undefined }
    ) => {
      const requestId = ++requestIdRef.current;
      setLoading(true);
      try {
        const data = await catalogService.items({
          // Key mapping — the shelf-filter echo uses URL-style names
          // (collection / brand / origin / q) while the service contract
          // uses its own (categorySlug / brandSlug / originSlug / query).
          // Mapping them explicitly keeps Load-more and sort batches scoped
          // to the SAME shelf — spreading the raw echo silently dropped
          // every filter and page 2+ mixed in the whole catalog.
          categorySlug: query?.collection,
          brandSlug: overrides?.brand ?? query?.brand,
          originSlug: query?.origin,
          query: overrides?.q ?? query?.q,
          availability: overrides?.availability ?? availability,
          sort: sortKey,
          page,
          pageSize: PAGE_SIZE,
        });
        if (requestId !== requestIdRef.current) return; // a newer request superseded this one
        // Same active-origin re-price as the server-rendered first batch:
        // on origin shelves every card shows THAT line's price.
        const cards = toCardItems(data.items, { activeOriginSlug: query?.origin });
        setTotalCount(data.total);
        setItems((prev) => (mode === "append" && page > 1 ? [...prev, ...cards] : cards));
      } catch {
        // Keep the last-good list — the Load more button stays available so
        // the next click retries the same batch.
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    },
    [query, availability]
  );

  // Apply the URL's ?brand= / ?q= facets once on mount (see the state
  // note). ?q= is the deep link the search page's category chips carry
  // (/collections/<slug>?q=<term>): it pre-fills the scoped search box
  // and narrows the first batch, so the combined view is one URL.
  //
  // The state updates run on a microtask rather than synchronously in
  // the effect body — react-hooks/set-state-in-effect flags synchronous
  // setState in effects for cascading renders; the mountedRef guard makes
  // this a run-exactly-once initialisation, and the deferral changes
  // nothing observable (the fetch fires in parallel).
  const mountedRef = useRef(false);
  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const brandFromUrl = params.get("brand")?.trim();
    const qFromUrl = params.get("q")?.trim();
    if (brandFromUrl || qFromUrl) {
      void Promise.resolve().then(() => {
        if (brandFromUrl) setBrandFacet(brandFromUrl);
        if (qFromUrl) {
          setSearchValue(qFromUrl);
          setSearch(qFromUrl);
        }
        void fetchBatch(1, "featured", "replace", {
          q: qFromUrl || undefined,
          availability,
          brand: brandFromUrl,
        });
      });
    }
  }, [fetchBatch, availability]);

  const onLoadMore = () => {
    void fetchBatch(Math.floor(items.length / PAGE_SIZE) + 1, sort, "append", { q: search, availability, brand: brandFacet });
  };

  const onSortChange = (next: string) => {
    const sortKey = next as SortKey;
    setSort(sortKey);
    // Server-side sort: refetch the first batch under the new ordering
    // (the Load-more batch sequence restarts from there).
    void fetchBatch(1, sortKey, "replace", { q: search, availability, brand: brandFacet });
  };

  // Search submits IN PLACE over this shelf — the API intersects q with
  // the page's collection/brand/origin scope. Submitting an empty term
  // restores the unfiltered shelf (same box acts as the reset).
  const onSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    setSearch(q);
    void fetchBatch(1, sort, "replace", { q, availability, brand: brandFacet });
  };

  const onAvailabilityChange = (next: AvailabilityFilter) => {
    setAvailability(next);
    void fetchBatch(1, sort, "replace", { q: search, availability: next, brand: brandFacet });
  };

  // Clear the client-side ?brand= facet: drop the param from the URL and
  // refetch the unfiltered shelf (the page's base scope only).
  const clearBrandFacet = () => {
    setBrandFacet(undefined);
    router.replace(window.location.pathname, { scroll: false });
    void fetchBatch(1, sort, "replace", { q: search, availability, brand: undefined });
  };

  // Clear the ?q= search facet (the deep-link term from the search page's
  // category chips): empty the box, drop the URL param and refetch the
  // base shelf.
  const clearSearchFacet = () => {
    setSearchValue("");
    setSearch("");
    router.replace(window.location.pathname, { scroll: false });
    void fetchBatch(1, sort, "replace", { q: undefined, availability, brand: brandFacet });
  };

  // Display label for the active brand facet (slug OR exact name in the
  // URL — resolve to the friendly brand name when known).
  const brandFacetLabel = brandFacet
    ? (knownBrands?.find((b) => b.slug.toLowerCase() === brandFacet.toLowerCase()) ??
        knownBrands?.find((b) => b.name.toLowerCase() === brandFacet.toLowerCase()))?.name ?? brandFacet
    : undefined;

  // Facet counts — a multi-origin listing counts toward EVERY line it
  // stocks. Computed over the ACCUMULATED batches (same contract as the
  // search page), so chips reflect the products the visitor has seen.
  const counts = useMemo(
    () => (showOriginFilter ? originCountsFor(items) : undefined),
    [items, showOriginFilter]
  );

  const hasMore = items.length < totalCount && !loading;

  // One sort control, shared by both rows it can appear in.
  const sortControl = showSort ? (
    <label className="flex items-center gap-2.5 text-[0.8rem] text-muted-foreground">
      <span>Sort</span>
      <Select
        aria-label="Sort items in this list"
        value={sort}
        onChange={(e) => onSortChange(e.target.value)}
        disabled={loading}
        className="h-11 w-48 text-[0.8rem]"
      >
        {SORT_OPTION_LIST.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </label>
  ) : null;

  return (
    <div className="space-y-6">
      {/* Active client-side facets — clearable (mirrors the origin
          pages' active-filter bar). Renders before the search box so the
          filtered state is visible without scrolling. */}
      {(brandFacetLabel || search) && (
        <div role="group" aria-label="Active filters" className="flex flex-wrap items-center gap-2">
          <span className="text-[0.78rem] uppercase tracking-[0.14em] text-muted-foreground">Filtered by</span>
          {brandFacetLabel && (
            <button
              type="button"
              onClick={clearBrandFacet}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-violet-glow/50 bg-violet-glow/15 px-4 text-[0.8rem] font-medium text-foreground transition-colors hover:border-violet-glow/80"
              aria-label={`Brand: ${brandFacetLabel} — clear this filter`}
            >
              Brand: {brandFacetLabel}
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
          {search && (
            <button
              type="button"
              onClick={clearSearchFacet}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-violet-glow/50 bg-violet-glow/15 px-4 text-[0.8rem] font-medium text-foreground transition-colors hover:border-violet-glow/80"
              aria-label={`Search: ${search} — clear this filter`}
            >
              Search: “{search}”
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {showSearch && (
        <form role="search" onSubmit={onSearchSubmit}>
          <div className="relative flex max-w-xl items-center">
            <Search className="pointer-events-none absolute left-4 size-[1.05rem] text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-12 w-full rounded-full border border-line bg-foreground/[0.03] pl-11 pr-24 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-violet-glow/50 focus:outline-none"
            />
            <button
              type="submit"
              className="absolute right-1.5 inline-flex h-9 items-center rounded-full bg-primary px-5 text-[0.8rem] font-medium text-primary-foreground transition-[filter] hover:brightness-110"
            >
              Search
            </button>
          </div>
        </form>
      )}

      {/* Category chips — same row order as the discover page: search,
          then categories, then origin lines. */}
      {categories && categories.length > 0 && (
        <CategoryFilterChips
          categories={categories}
          activeSlug={activeCategorySlug}
          context={categoryChipContext}
        />
      )}

      {showOriginFilter && <OriginFilterChips counts={counts} context={originFilterContext} />}

      {/* Availability + sort — one controls row (mirrors the discover page). */}
      {showAvailability && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <FilterBar
            options={AVAILABILITY_OPTIONS}
            value={availability}
            onChange={onAvailabilityChange}
            ariaLabel="Filter by availability"
          />
          {sortControl}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-[0.8rem] text-muted-foreground">
          {totalCount > 0
            ? `Showing ${Math.min(items.length, totalCount)} of ${totalCount} ${totalCount === 1 ? "product" : "products"}`
            : "No products match this view"}
        </p>
        {!showAvailability && sortControl}
      </div>

      <LoadMoreGrid
        items={items}
        total={totalCount}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        loading={loading}
        columns={columns}
        emptyTitle={emptyTitle}
        emptyBody={
          brandFacet && totalCount === 0
            ? "Nothing here matches the active brand filter — clear it above or explore the full shelf."
            : emptyBody
        }
        loadMoreLabel={loadMoreLabel}
        activeOriginSlug={query?.origin}
      />
    </div>
  );
}
