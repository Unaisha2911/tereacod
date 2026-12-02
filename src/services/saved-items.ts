import { create } from "zustand";
import type { SavedItem } from "@/types";
import { useAuth } from "@/services/account";
import { fetchJsonWithRetry } from "@/lib/client-fetch";

/**
 * SAVED-ITEMS STORE (API-backed for signed-in users)
 * --------------------------------------------------
 * Guests: local store persisted to sessionStorage — the list survives a
 * reload on this device/tab (matching the promise made on /saved) and is
 * pushed to the account at sign-in. Signed-in: every toggle/remove mirrors
 * to /api/v1/account/saved and the list is hydrated from the server at
 * bootstrap. The optimistic store keeps badges and card hearts instant.
 */

const GUEST_SAVED_KEY = "tereacod.saved.v1";

function persistSaved(items: SavedItem[]): void {
  try {
    sessionStorage.setItem(GUEST_SAVED_KEY, JSON.stringify(items));
  } catch {
    // Private mode / quota — persistence is best-effort.
  }
}

function loadPersistedSaved(): SavedItem[] {
  try {
    const raw = sessionStorage.getItem(GUEST_SAVED_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i): i is SavedItem =>
        Boolean(i) && typeof (i as SavedItem).itemId === "string" && typeof (i as SavedItem).savedAt === "string"
    );
  } catch {
    return [];
  }
}

interface SavedItemsState {
  items: SavedItem[];
  hydrated: boolean;
  has: (itemId: string) => boolean;
  toggle: (itemId: string) => "added" | "removed";
  remove: (itemId: string) => void;
  clear: () => void;
  setItems: (items: SavedItem[]) => void;
  setHydrated: () => void;
}

// IMPORTANT: the store MUST start with `items: []` on BOTH the server and
// the client's first render. Reading sessionStorage at module-init time
// (the previous shape: `items: loadPersistedSaved()`) made the server
// render every bookmark button as aria-pressed="false" while the client's
// first hydrating render read the persisted list and rendered
// aria-pressed="true" for previously-saved items — a textbook
// server/client markup mismatch that surfaced as React error #441 on
// hard refresh after client-side navigation (back button or breadcrumb
// onto any page containing an ItemCard or ProductSaveButton).
//
// The sessionStorage read is deferred to a macrotask (setTimeout 0) so it
// runs AFTER React commits the first paint — the same pattern the
// placed-orders store uses. The `hydrated` flag flips to true once the
// persisted list (if any) has been merged in.
export const useSavedItems = create<SavedItemsState>((set, get) => ({
  items: [],
  hydrated: false,
  has: (itemId) => get().items.some((i) => i.itemId === itemId),
  toggle: (itemId) => {
    const exists = get().items.some((i) => i.itemId === itemId);
    set((state) => ({
      items: exists
        ? state.items.filter((i) => i.itemId !== itemId)
        : [...state.items, { itemId, savedAt: new Date().toISOString() }],
    }));
    persistSaved(get().items);
    void syncToggle(itemId, exists);
    return exists ? "removed" : "added";
  },
  remove: (itemId) => {
    set((state) => ({ items: state.items.filter((i) => i.itemId !== itemId) }));
    persistSaved(get().items);
    void syncToggle(itemId, true);
  },
  clear: () => {
    set({ items: [] });
    persistSaved([]);
  },
  setItems: (items) => {
    set({ items });
    // Keep the session mirror in step (sign-out writes [] here, which
    // wipes the previous session's list on a shared browser).
    persistSaved(items);
  },
  setHydrated: () => set({ hydrated: true }),
}));

// Restore the persisted guest list AFTER the first client paint — never at
// module init. Runs only in the browser; on the server this block is a
// no-op and the store stays at its initial `items: []`.
if (typeof window !== "undefined") {
  window.setTimeout(() => {
    const persisted = loadPersistedSaved();
    if (persisted.length > 0) {
      // Merge, don't overwrite: bootstrap (hydrateSavedItemsFromServer) may
      // already have pushed signed-in items into the store by the time this
      // deferred restore fires — drop any persisted ids already present so
      // we never double a bookmark.
      const current = useSavedItems.getState().items;
      const existingIds = new Set(current.map((i) => i.itemId));
      const merged = [...current, ...persisted.filter((i) => !existingIds.has(i.itemId))];
      useSavedItems.setState({ items: merged, hydrated: true });
    } else {
      useSavedItems.setState({ hydrated: true });
    }
  }, 0);
}

async function syncToggle(itemId: string, removing: boolean): Promise<void> {
  try {
    const auth = useAuth.getState();
    if (!auth.hydrated || !auth.user) return; // guest — local only
    if (removing) {
      await fetch(`/api/v1/account/saved?product=${encodeURIComponent(itemId)}`, { method: "DELETE" });
    } else {
      await fetch("/api/v1/account/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: itemId }),
      });
    }
  } catch {
    // Offline — local state stands; sync on next toggle.
  }
}

/** Bootstrap hydration for signed-in users. */
export async function hydrateSavedItemsFromServer(signedIn: boolean): Promise<void> {
  if (!signedIn) {
    useSavedItems.getState().setHydrated();
    return;
  }
  // Push locally-saved (guest) ids up BEFORE the server list replaces local
  // state — otherwise anything bookmarked while signed out is destroyed.
  const localIds = useSavedItems.getState().items.map((i) => i.itemId);
  await Promise.all(
    localIds.map((itemId) =>
      fetch("/api/v1/account/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: itemId }),
      }).catch(() => undefined)
    )
  );
  try {
    const body = await fetchJsonWithRetry<{ data: { saved: SavedItem[] } }>("/api/v1/account/saved");
    useSavedItems.getState().setItems(body.data.saved ?? []);
  } catch {
    // Offline — keep local items.
  } finally {
    useSavedItems.getState().setHydrated();
  }
}

/** Service facade — keeps components decoupled from the store internals. */
export const savedItemsService = {
  async list(): Promise<SavedItem[]> {
    return useSavedItems.getState().items;
  },
  toggle(itemId: string) {
    return useSavedItems.getState().toggle(itemId);
  },
  has(itemId: string) {
    return useSavedItems.getState().has(itemId);
  },
  remove(itemId: string) {
    useSavedItems.getState().remove(itemId);
  },
};
