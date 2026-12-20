// Catalog store: merges the seeded manifest with IndexedDB uploads.
// The store exposes a STABLE snapshot array (identity changes only when the
// underlying data changes) — required by useSyncExternalStore, which re-renders
// infinitely if getSnapshot returns a fresh reference every call.
import { useSyncExternalStore } from "react";
import type { ContentItem, Manifest } from "./content";
import { getUploadMetaAll } from "./idb";

let seeded: ContentItem[] = [];
let uploads: ContentItem[] = [];
let snapshot: ContentItem[] = [];
let loaded = false;
let loadingPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function rebuild() {
  snapshot = [...uploads, ...seeded];
}

function emit() {
  listeners.forEach((l) => l());
}

function baseUrl(): string {
  const base = (import.meta as any).env?.BASE_URL ?? "/";
  return base.endsWith("/") ? base : base + "/";
}

export async function loadCatalog(): Promise<void> {
  if (loadingPromise) return loadingPromise;
  loadingPromise = (async () => {
    const res = await fetch(baseUrl() + "content/manifest.json");
    const manifest: Manifest = await res.json();
    seeded = manifest.items.map((it) => ({ ...it, origin: "seeded" as const }));
    const rows = await getUploadMetaAll();
    uploads = rows.map((r) => r.meta as ContentItem);
    loaded = true;
    rebuild();
    emit();
  })();
  return loadingPromise;
}

export function addUploadItem(item: ContentItem) {
  uploads = [item, ...uploads.filter((u) => u.id !== item.id)];
  rebuild();
  emit();
}

export function removeUploadItem(id: string) {
  uploads = uploads.filter((u) => u.id !== id);
  rebuild();
  emit();
}

export function refreshUploads(): Promise<void> {
  return getUploadMetaAll().then((rows) => {
    uploads = rows.map((r) => r.meta as ContentItem);
    rebuild();
    emit();
  });
}

/** Stable snapshot — do not mutate. Identity changes only when data changes. */
export function allItems(): ContentItem[] {
  return snapshot;
}

export function isLoaded(): boolean {
  return loaded;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useCatalog(): { items: ContentItem[]; loaded: boolean } {
  const items = useSyncExternalStore(subscribe, allItems, allItems);
  return { items, loaded };
}
