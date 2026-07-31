/**
 * Cross-tab / cross-reload cache for listing data, keyed by URL path.
 *
 * Written on card click (browse page) so the subsequent page view on the
 * destination detail page receives the same field values extracted from the
 * card, rather than re-extracting from the detail page DOM which can produce
 * different values (different selectors, timing, text truncation).
 *
 * Stored in localStorage so it survives full page reloads and new-tab navigation.
 */

import type { ListingData } from '../types/index.js';

const CACHE_KEY = '_aep_listingCache';
const TTL_MS = 30 * 60 * 1000; // 30 minutes

interface CacheEntry {
  data: ListingData;
  ts: number;
}

type CacheMap = Record<string, CacheEntry>;

function readMap(): CacheMap {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as CacheMap)
      : {};
  } catch {
    return {};
  }
}

function writeMap(map: CacheMap): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    // localStorage full or disabled — best-effort, swallow
  }
}

function prune(map: CacheMap): CacheMap {
  const cutoff = Date.now() - TTL_MS;
  const fresh: CacheMap = {};
  Object.entries(map).forEach(([k, v]) => {
    if (v && typeof v.ts === 'number' && v.ts >= cutoff) {
      fresh[k] = v;
    }
  });
  return fresh;
}

/**
 * Stores listing data in the localStorage cache keyed by `path`.
 * Prunes entries older than TTL on every write to keep the map bounded.
 */
export function writeListingCache(path: string, data: ListingData): void {
  if (!path || !data) return;
  const map = prune(readMap());
  map[path] = { data, ts: Date.now() };
  writeMap(map);
}

/**
 * Retrieves listing data from the localStorage cache by `path`.
 * Returns null if no entry exists or if the entry is older than TTL.
 */
export function readListingCache(path: string): ListingData | null {
  if (!path) return null;
  const map = readMap();
  const entry = map[path];
  if (!entry) return null;
  if (Date.now() - entry.ts > TTL_MS) return null;
  return entry.data;
}
