import type { CatalogItem } from "@/types";

/**
 * SHARED CATALOG FILTERS
 * ----------------------
 * Availability facet vocabulary for every catalog shelf (discover,
 * collection pages, brand pages) and the API's ?availability= param.
 * Values map 1:1 to the repo's stock-band WHERE clauses, so client and
 * server stay in vocabulary sync (same contract as lib/catalog-sort).
 */
export type AvailabilityFilter = CatalogItem["availability"] | "all";

/** Canonical availability options, in display order. */
export const AVAILABILITY_OPTIONS: ReadonlyArray<{ value: AvailabilityFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "in_stock", label: "Available" },
  { value: "low_stock", label: "Low stock" },
  { value: "out_of_stock", label: "Out of stock" },
];
