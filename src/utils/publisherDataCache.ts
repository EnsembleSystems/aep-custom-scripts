/**
 * Cross-tab / cross-reload cache for publisher data, keyed by URL path.
 *
 * Used when the destination page can't extract publisher data from its own
 * DOM at the time the pageView fires (e.g. integration detail pages where
 * the publisher h4 renders after the SPA pageView debounce). Writers populate
 * the cache from the click on the originating card and from the SPA monitor's
 * onEmit; the pageView reader looks up by `window.location.pathname`.
 *
 * Stored in localStorage so it survives full page reloads, new-tab navigation,
 * and direct URL loads after a prior visit.
 */

import type { PublisherData } from '../types/index.js';

const CACHE_KEY = '_aep_publisherCache';
const TTL_MS = 30 * 60 * 1000; // 30 minutes

interface CacheEntry {
  data: PublisherData;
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
 * Stores publisher data in the localStorage cache keyed by `path`.
 * Prunes entries older than TTL on every write to keep the map bounded.
 */
export function writePublisherCache(path: string, data: PublisherData): void {
  if (!path || !data) return;
  const map = prune(readMap());
  map[path] = { data, ts: Date.now() };
  writeMap(map);
}

/**
 * Retrieves publisher data from the localStorage cache by `path`.
 * Returns null if no entry exists or if the entry is older than TTL.
 */
export function readPublisherCache(path: string): PublisherData | null {
  if (!path) return null;
  const map = readMap();
  const entry = map[path];
  if (!entry) return null;
  if (Date.now() - entry.ts > TTL_MS) return null;
  return entry.data;
}
