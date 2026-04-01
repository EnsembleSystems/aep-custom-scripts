/**
 * Listing Data API Interceptor for Adobe Experience Platform (AEP)
 *
 * Wraps window.fetch to intercept appregistry API responses and cache
 * listing metadata per app ID in window._adobePartners.listingDataCache.
 *
 * This enables listing data capture on link click events from the browse
 * page, where the detail page DOM has not yet rendered.
 *
 * Install early (e.g. Library Loaded / Page Top) so the interceptor is
 * in place before the SPA makes its first browse API call.
 */

import { executeScript } from '../../utils/script.js';
import { setPartnerState, getPartnerState } from '../../utils/globalState.js';
import type { Logger } from '../../utils/logger.js';
import type { ListingData, AppRegistryListing } from '../../types/index.js';

// URL pattern for appregistry API endpoints
const API_URL_PATTERN = /\/myxchng\/v2\/apps/;

/**
 * Formats an ISO date string to YYYY-MM-DD.
 * Returns empty string if the date cannot be parsed.
 */
function formatDate(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Transforms an appregistry API listing object into a ListingData object.
 * Products are stored as comma-separated codes (e.g. "AEM, ANLYTC, TRGT").
 */
export function toListingData(app: AppRegistryListing): ListingData {
  return {
    requiredProducts: (app.hostApps ?? []).join(', '),
    optionalProducts: (app.optionalProducts ?? []).join(', '),
    appType: app.appType ?? '',
    publishedDate: app.publishedDate ? formatDate(app.publishedDate) : '',
    version: app.version ?? '',
    language: '',
  };
}

/**
 * Caches listing data for one or more apps from an API response.
 */
function cacheListings(apps: AppRegistryListing[], logger: Logger): void {
  const cache = getPartnerState('listingDataCache') ?? {};

  apps.forEach((app) => {
    if (!app.id) return;
    cache[app.id] = toListingData(app);
    logger.log(`Cached listing data for app: ${app.id}`);
  });

  setPartnerState('listingDataCache', cache);
  logger.log(`Cache now has ${Object.keys(cache).length} entries`);
}

/**
 * Processes a JSON response body from the appregistry API.
 * Handles both browse (array at root or paginated) and detail (apps array) shapes.
 */
function processApiResponse(data: unknown, logger: Logger): void {
  if (!data || typeof data !== 'object') return;

  const record = data as Record<string, unknown>;

  // Detail response shape: { apps: [{ id, ... }] }
  if (Array.isArray(record.apps)) {
    cacheListings(record.apps as AppRegistryListing[], logger);
    return;
  }

  // Browse response shape: [{ id, ... }, ...]
  if (Array.isArray(data)) {
    cacheListings(data as AppRegistryListing[], logger);
    return;
  }

  // Paginated browse shape: { results: [...] } or similar wrapper
  const possibleArrays = Object.values(record).filter(Array.isArray);
  if (possibleArrays.length === 1) {
    const items = possibleArrays[0] as AppRegistryListing[];
    if (items.length > 0 && typeof items[0] === 'object' && 'id' in (items[0] as object)) {
      cacheListings(items, logger);
    }
  }
}

/**
 * Installs a fetch interceptor that monitors appregistry API responses.
 * Idempotent — only installs once per page lifecycle.
 */
function installFetchInterceptor(logger: Logger): void {
  if (getPartnerState('listingDataInterceptorHooked')) {
    logger.log('Fetch interceptor already installed, skipping');
    return;
  }

  const originalFetch = window.fetch;

  window.fetch = function interceptedFetch(
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> {
    let url: string;
    if (typeof input === 'string') {
      url = input;
    } else if (input instanceof URL) {
      url = input.href;
    } else {
      url = input.url;
    }

    if (!API_URL_PATTERN.test(url)) {
      return originalFetch.call(this, input, init);
    }

    // Store the API origin and request headers on first match so the hover prefetcher
    // can make authenticated requests with the same credentials as the SPA
    if (!getPartnerState('listingDataApiBaseUrl')) {
      try {
        setPartnerState('listingDataApiBaseUrl', new URL(url).origin);
      } catch {
        // Ignore invalid URLs
      }
    }

    if (!getPartnerState('listingDataApiRequestInit') && init) {
      // Store a copy of the init (headers, credentials, etc.) for reuse in prefetch calls
      setPartnerState('listingDataApiRequestInit', { ...init, body: undefined, signal: undefined });
    }

    return originalFetch.call(this, input, init).then((response) => {
      // Clone so the SPA can still read the body
      const clone = response.clone();

      clone
        .json()
        .then((json: unknown) => {
          logger.log('Intercepted appregistry API response', url);
          processApiResponse(json, logger);
        })
        .catch(() => {
          // Silently ignore non-JSON or parse errors
        });

      return response;
    });
  };

  setPartnerState('listingDataInterceptorHooked', true);
  logger.log('Fetch interceptor installed for appregistry API');
}

/**
 * Main entry point — installs the fetch interceptor.
 * @param testMode - Set to true for console testing
 */
export default function listingDataApiInterceptorScript(testMode: boolean = false): void {
  executeScript(
    {
      scriptName: 'Listing Data API Interceptor',
      testMode,
      testHeaderTitle: 'LISTING DATA API INTERCEPTOR - TEST MODE',
      onError: (error, logger) => {
        logger.error('Failed to install listing data interceptor:', error);
        return null;
      },
    },
    (logger) => {
      installFetchInterceptor(logger);
      return null;
    }
  );
}
