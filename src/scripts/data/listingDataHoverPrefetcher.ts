/**
 * Listing Data Hover Prefetcher for Adobe Experience Platform (AEP)
 *
 * Listens for mouseenter events on links matching the /apps/ URL pattern.
 * When a listing card link is hovered, pre-fetches and caches that app's
 * listing data from the appregistry detail endpoint.
 *
 * This bridges the timing gap where the fetch interceptor misses the initial
 * browse API call (fired before the Launch library loads). By the time a user
 * hovers and then clicks a card (~50–500ms), the fetch has completed and the
 * data is in the cache for the before-event-send callback to use.
 *
 * Prerequisites:
 * - listingDataApiInterceptor must run first (stores listingDataApiBaseUrl)
 * - Install on the browse page via a Library Loaded rule after the interceptor
 */

import { executeScript } from '../../utils/script.js';
import { getPartnerState, setPartnerState } from '../../utils/globalState.js';
import { toListingData } from './listingDataApiInterceptor.js';
import { extractAppIdFromPath } from './extractListingData.js';
import type { Logger } from '../../utils/logger.js';
import type { AppRegistryListing } from '../../types/index.js';

const FETCH_TIMEOUT_MS = 5000;

/**
 * Fetches listing data for a single app ID from the appregistry detail endpoint
 * and merges it into the listing data cache.
 */
async function prefetchListingForAppId(appId: string, logger: Logger): Promise<void> {
  // Already cached — nothing to do
  const existing = getPartnerState('listingDataCache')?.[appId];
  if (existing) {
    logger.log(`App ${appId} already cached, skipping prefetch`);
    return;
  }

  const apiBaseUrl = getPartnerState('listingDataApiBaseUrl');
  if (!apiBaseUrl) {
    logger.log('No API base URL stored yet, cannot prefetch');
    return;
  }

  const requestInit = getPartnerState('listingDataApiRequestInit');
  if (!requestInit) {
    logger.log('No stored request init yet, cannot prefetch (interceptor has not fired)');
    return;
  }

  const url = `${apiBaseUrl}/myxchng/v2/apps/${appId}`;
  logger.log(`Prefetching listing data for app: ${appId}`, url);

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    const response = await fetch(url, { ...requestInit, signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) {
      logger.log(`Prefetch request failed: ${response.status}`);
      return;
    }

    const data = (await response.json()) as Record<string, unknown>;
    const apps = data?.apps as AppRegistryListing[] | undefined;

    if (!Array.isArray(apps) || apps.length === 0) {
      logger.log('No apps found in prefetch response');
      return;
    }

    const cache = getPartnerState('listingDataCache') ?? {};
    cache[appId] = toListingData(apps[0]);
    setPartnerState('listingDataCache', cache);

    logger.log(`Prefetched and cached listing data for app: ${appId}`, cache[appId]);
  } catch (error) {
    // Best-effort — silently ignore timeouts and network errors
    logger.log('Prefetch error (ignored)', error);
  }
}

/**
 * Handles mouseenter events: finds the nearest /apps/ link and triggers a prefetch.
 */
function onMouseEnter(event: Event, logger: Logger): void {
  const target = event.target as Element | null;
  if (!target) return;

  const link = target.closest('a');
  if (!link) return;

  const href = link.getAttribute('href');
  if (!href) return;

  const appId = extractAppIdFromPath(href);
  if (!appId) return;

  prefetchListingForAppId(appId, logger);
}

/**
 * Installs a capture-phase mouseenter listener on document.
 * Idempotent — only installs once per page lifecycle.
 */
function installHoverPrefetcher(logger: Logger): void {
  if (getPartnerState('listingDataHoverPrefetcherHooked')) {
    logger.log('Hover prefetcher already installed, skipping');
    return;
  }

  document.addEventListener('mouseenter', (event) => onMouseEnter(event, logger), true);

  setPartnerState('listingDataHoverPrefetcherHooked', true);
  logger.log('Hover prefetcher installed');
}

/**
 * Main entry point — installs the hover prefetcher.
 * @param testMode - Set to true for console testing
 */
export default function listingDataHoverPrefetcherScript(testMode: boolean = false): void {
  executeScript(
    {
      scriptName: 'Listing Data Hover Prefetcher',
      testMode,
      testHeaderTitle: 'LISTING DATA HOVER PREFETCHER - TEST MODE',
      onError: (error, logger) => {
        logger.error('Failed to install hover prefetcher:', error);
        return null;
      },
    },
    (logger) => {
      installHoverPrefetcher(logger);
      return null;
    }
  );
}
