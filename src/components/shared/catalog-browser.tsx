"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Select } from "@/components/forms/fields";
import { SORT_OPTION_LIST, type SortKey } from "@/lib/catalog-sort";
import { AVAILABILITY_OPTIONS, type AvailabilityFilter } from "@/lib/catalog-filters";
import { originCountsFor } from "@/lib/catalog-origin";
import { OriginFilterChips } from "./origin-filter-chips";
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
  columns?: 3 | 4;
  emptyTitle?: string;
  emptyBody?: string;
  loadMoreLabel?: string;
}) {
  const [items, setItems] = useState<CatalogCardItem[]>(initialItems);
  const [totalCount, setTotalCount] = useState(total);
  const [sort, setSort] = useState<SortKey>("featured");
  const [loading, setLoading] = useState(false);
  // Scoped search — the input mirrors what the visitor types; `search`
  // holds the COMMITTED term that page 2+ and sort/availability batches
  // reuse (typing without submitting never desyncs the batch sequence).
  const [searchValue, setSearchValue] = useState("");
  const [search, setSearch] = useState("");
  const [availability, setAvailability] = useState<AvailabilityFilter>("all");
  // Guards against a superseded request writing stale results (sort race).
  const requestIdRef = useRef(0);

  // The island remounts per navigation (each server page renders a fresh
  // element), so props are stable for this component's lifetime.
  const fetchBatch = useCallback(
    async (
      page: number,
      sortKey: SortKey,
      mode: "replace" | "append",
      overrides?: { q?: string; availability?: AvailabilityFilter }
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
          brandSlug: query?.brand,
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

  const onLoadMore = () => {
    void fetchBatch(Math.floor(items.length / PAGE_SIZE) + 1, sort, "append", { q: search, availability });
  };

  const onSortChange = (next: string) => {
    const sortKey = next as SortKey;
    setSort(sortKey);
    // Server-side sort: refetch the first batch under the new ordering
    // (the Load-more batch sequence restarts from there).
    void fetchBatch(1, sortKey, "replace", { q: search, availability });
  };

  // Search submits IN PLACE over this shelf — the API intersects q with
  // the page's collection/brand/origin scope. Submitting an empty term
  // restores the unfiltered shelf (same box acts as the reset).
  const onSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    setSearch(q);
    void fetchBatch(1, sort, "replace", { q, availability });
  };

  const onAvailabilityChange = (next: AvailabilityFilter) => {
    setAvailability(next);
    void fetchBatch(1, sort, "replace", { q: search, availability: next });
  };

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
        emptyBody={emptyBody}
        loadMoreLabel={loadMoreLabel}
        activeOriginSlug={query?.origin}
      />
    </div>
  );
}
