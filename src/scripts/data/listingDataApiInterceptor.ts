/**
 * Listing Data API Interceptor for Adobe Experience Platform (AEP)
 *
 * Wraps window.fetch to capture the appregistry API base URL and request
 * credentials on the first matching request. These are stored in
 * window._adobePartners so listingDataHoverPrefetcher can make authenticated
 * prefetch requests without re-implementing credential discovery.
 *
 * Does NOT cache listing data — caching is handled exclusively by
 * listingDataHoverPrefetcher on card hover.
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
 * Returns undefined if the input is not a non-empty string or cannot be parsed.
 */
function formatDate(raw: string): string | undefined {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return undefined;
  }
  // Use UTC methods — API dates are ISO strings (UTC), local methods cause off-by-one in non-UTC timezones
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Transforms an appregistry API listing object into a ListingData object.
 * Products are stored as comma-separated codes (e.g. "AEM, ANLYTC, TRGT").
 */
export function toListingData(app: AppRegistryListing): ListingData {
  // Guard against the API returning publishedDate as an array instead of a string.
  // An empty array [] is truthy in JS, so the type check is required here.
  const rawDate = typeof app.publishedDate === 'string' ? app.publishedDate : undefined;
  return {
    requiredProducts: app.hostApps ?? [],
    optionalProducts: app.optionalProducts ?? [],
    appType: app.appType ?? '',
    publishedDate: rawDate ? formatDate(rawDate) : undefined,
    version: app.version ?? '',
    language: '',
  };
}

/**
 * Installs a fetch interceptor that captures the appregistry API base URL
 * and request credentials on the first matching request.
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

    return originalFetch.call(this, input, init);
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
