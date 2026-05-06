/**
 * Listing Data Extractor for Adobe Experience Platform (AEP)
 *
 * Primary strategy: look up cached data from the appregistry API
 * (populated by listingDataApiInterceptor).
 *
 * Fallback strategy: extract from DOM elements on listing detail pages.
 * Targets the meta information list (ul[aria-label="meta information"]) and
 * product sections (h4 headings with sibling p elements).
 *
 * Returns an object matching the ListingData type.
 */

import { executeScript } from '../../utils/script.js';
import { getTextContent } from '../../utils/dom.js';
import { getPartnerState } from '../../utils/globalState.js';
import type { Logger } from '../../utils/logger.js';
import type { ListingData } from '../../types/index.js';

// Text prefixes used to identify menu item types
const DATE_PREFIX = 'Published:';
const VERSION_PREFIX = 'Version';

// Selectors
const META_LIST_SELECTOR = 'ul[aria-label="meta information"]';
const MENU_ITEM_LABEL_SELECTOR = '.spectrum-Menu-itemLabel';

/**
 * Extracts product list text from the <p> sibling following an <h4> with the given heading.
 * Handles pages with "Required" only, "Optional" only, or both.
 */
function extractProductsByHeading(heading: string, logger: Logger, root?: Element): string {
  const headings = (root ?? document).querySelectorAll<HTMLElement>('h4');

  for (let i = 0; i < headings.length; i += 1) {
    if (headings[i].textContent?.trim() === heading) {
      const sibling = headings[i].nextElementSibling;
      if (sibling && sibling.tagName === 'P') {
        const text = getTextContent(sibling);
        logger.log(`Found ${heading} products`, text);
        return text;
      }
    }
  }

  logger.log(`No ${heading} products section found`);
  return '';
}

/**
 * Splits a comma-separated products string into a trimmed array, filtering empty entries.
 */
function splitProducts(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Extracts optional products using data-testid first, then heading fallback.
 * Returns a string array to match the AEP schema's JSONArray expectation.
 */
function extractOptionalProducts(logger: Logger, root?: Element): string[] {
  // Strategy 1: data-testid
  const byTestId = (root ?? document).querySelector<HTMLElement>(
    '[data-testid="supportedProduct-display"]'
  );
  if (byTestId) {
    const text = getTextContent(byTestId);
    if (text) {
      logger.log('Found optional products via data-testid', text);
      return splitProducts(text);
    }
  }

  // Strategy 2: heading fallback
  return splitProducts(extractProductsByHeading('Optional', logger, root));
}

/**
 * Extracts required products via heading scan (no data-testid observed).
 * Returns a string array to match the AEP schema's JSONArray expectation.
 */
function extractRequiredProducts(logger: Logger, root?: Element): string[] {
  return splitProducts(extractProductsByHeading('Required', logger, root));
}

/**
 * Gets all menu item label texts from the meta information list.
 */
function getMenuItemLabels(metaList: Element): string[] {
  const labels = metaList.querySelectorAll<HTMLElement>(MENU_ITEM_LABEL_SELECTOR);
  const texts: string[] = [];

  for (let i = 0; i < labels.length; i += 1) {
    const text = getTextContent(labels[i]);
    if (text) {
      texts.push(text);
    }
  }

  return texts;
}

/**
 * Extracts app type from the meta list via data-testid="abd-app".
 * No text-based fallback — language labels are indistinguishable by text alone.
 */
function extractAppType(metaList: Element, logger: Logger): string {
  const byTestId = metaList.querySelector<HTMLElement>('[data-testid="abd-app"]');
  if (byTestId) {
    const label = byTestId.querySelector<HTMLElement>(MENU_ITEM_LABEL_SELECTOR);
    const text = getTextContent(label);
    if (text) {
      logger.log('Found app type via data-testid', text);
      return text;
    }
  }

  logger.log('No app type found');
  return '';
}

/**
 * Formats a raw date string (e.g. "Mar 15, 2025") to YYYY-MM-DD.
 * Returns undefined if the date cannot be parsed.
 */
function formatDate(raw: string): string | undefined {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return undefined;
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Extracts published date from the meta list.
 * Strategy 1: data-testid="date-display" label text
 * Strategy 2: menu item starting with "Published:"
 * Returns the date in YYYY-MM-DD format, or undefined if not found or unparseable.
 * An unparseable raw string is never returned — that would fail AEP date validation.
 */
function extractPublishedDate(
  metaList: Element,
  labels: string[],
  logger: Logger
): string | undefined {
  // Strategy 1: data-testid
  const byTestId = metaList.querySelector<HTMLElement>('[data-testid="date-display"]');
  if (byTestId) {
    const label = byTestId.querySelector<HTMLElement>(MENU_ITEM_LABEL_SELECTOR);
    const text = getTextContent(label);
    if (text) {
      const raw = text.replace(DATE_PREFIX, '').trim();
      const date = formatDate(raw);
      logger.log('Found published date via data-testid', date ?? raw);
      return date;
    }
  }

  // Strategy 2: text scan
  for (let i = 0; i < labels.length; i += 1) {
    if (labels[i].startsWith(DATE_PREFIX)) {
      const raw = labels[i].replace(DATE_PREFIX, '').trim();
      const date = formatDate(raw);
      logger.log('Found published date via text scan', date ?? raw);
      return date;
    }
  }

  logger.log('No published date found');
  return undefined;
}

/**
 * Extracts version from the meta list.
 * Strategy 1: data-testid="version-display" label text
 * Strategy 2: menu item starting with "Version"
 * Returns the version number only (strips "Version " prefix).
 */
function extractVersion(metaList: Element, labels: string[], logger: Logger): string {
  // Strategy 1: data-testid
  const byTestId = metaList.querySelector<HTMLElement>('[data-testid="version-display"]');
  if (byTestId) {
    const label = byTestId.querySelector<HTMLElement>(MENU_ITEM_LABEL_SELECTOR);
    const text = getTextContent(label);
    if (text) {
      const version = text.replace(/^Version\s*/i, '').trim();
      logger.log('Found version via data-testid', version);
      return version;
    }
  }

  // Strategy 2: text scan
  for (let i = 0; i < labels.length; i += 1) {
    if (labels[i].startsWith(VERSION_PREFIX)) {
      const version = labels[i].replace(/^Version\s*/i, '').trim();
      logger.log('Found version via text scan', version);
      return version;
    }
  }

  logger.log('No version found');
  return '';
}

/**
 * Extracts language from the meta list by DOM elimination.
 * The language <li> is the one without a recognized data-testid (date-display, version-display, abd-app).
 * Takes only the first language, trimming "and X more language(s)" suffix.
 */
function extractLanguages(metaList: Element, logger: Logger): string {
  const items = metaList.querySelectorAll<HTMLElement>('li');

  for (let i = 0; i < items.length; i += 1) {
    const testId = items[i].getAttribute('data-testid') || '';
    if (testId !== 'date-display' && testId !== 'version-display' && testId !== 'abd-app') {
      const label = items[i].querySelector<HTMLElement>(MENU_ITEM_LABEL_SELECTOR);
      const text = getTextContent(label);
      if (text) {
        const language = text.replace(/\s+and\s+\d+\s+more\s+languages?/i, '').trim();
        logger.log('Found language', language);
        return language;
      }
    }
  }

  logger.log('No languages found');
  return '';
}

// ============================================================================
// APP ID EXTRACTION
// ============================================================================

/**
 * Listing page URL pattern: /apps/{type}/{id}/{slug}
 * Index:                      0     1     2    3
 * (index 0 is empty string before leading /)
 *
 * Detail pages have an alphanumeric app ID at index 3 (e.g. "602632", "ab4652qt68").
 * Browse/listing pages omit the ID segment entirely (e.g. "/apps/ec", "/apps/ec?product=All").
 *
 * cc-type apps are not supported by the appregistry detail endpoint
 * (/myxchng/v2/apps/{id}), so they are excluded from prefetching and
 * fall through to DOM extraction instead.
 */
const APP_ID_PATH_INDEX = 3;
const APP_TYPE_PATH_INDEX = 2;
const APPS_PATH_PREFIX = '/apps/';
const APP_ID_REGEX = /^[a-zA-Z0-9]+$/;
// 'cc' is excluded: not supported by the appregistry detail endpoint.
// 'browse' is excluded: /apps/browse/{type} is a category listing page, not a detail page.
// 'integrations' is excluded: served by a different endpoint; /myxchng/v2/apps/{id} 404s.
const EXCLUDED_APP_TYPES = new Set(['cc', 'browse', 'integrations']);

/**
 * Extracts the app ID from a URL path like /apps/ec/602632/autodx-3izw1
 * or /apps/ec/ab4652qt68/abd-ab4652qt68mcr.
 * Returns null if the path does not match the expected pattern, if the
 * ID segment is absent or not alphanumeric (indicating a browse/listing page),
 * or if the app type is not supported by the appregistry detail endpoint.
 */
export function extractAppIdFromPath(path: string): string | null {
  if (!path || !path.startsWith(APPS_PATH_PREFIX)) return null;
  const segments = path.split('/');
  const type = segments[APP_TYPE_PATH_INDEX];
  const appId = segments[APP_ID_PATH_INDEX];
  if (!appId || !APP_ID_REGEX.test(appId) || EXCLUDED_APP_TYPES.has(type)) return null;
  return appId;
}

// ============================================================================
// CACHE LOOKUP
// ============================================================================

/**
 * Looks up listing data from the API cache by app ID.
 * Returns null if the cache is empty or has no entry for this ID.
 */
export function getListingDataFromCache(appId: string | null, logger: Logger): ListingData | null {
  if (!appId) return null;

  const cache = getPartnerState('listingDataCache');
  if (!cache) {
    logger.log('No listing data cache available');
    return null;
  }

  const cached = cache[appId];
  if (!cached) {
    logger.log(`No cached listing data for app ID: ${appId}`);
    return null;
  }

  logger.log(`Found cached listing data for app ID: ${appId}`, cached);
  return cached;
}

// ============================================================================
// DOM EXTRACTION (FALLBACK)
// ============================================================================

/**
 * Extracts listing data from DOM elements on a detail page.
 * Returns null if the meta information list is not present.
 */
function extractListingDataFromDOM(logger: Logger, root?: Element): ListingData | null {
  const metaList = (root ?? document).querySelector<HTMLElement>(META_LIST_SELECTOR);

  if (!metaList) {
    logger.log('No meta information list found in DOM');
    return null;
  }

  logger.log('Found meta information list in DOM');
  const labels = getMenuItemLabels(metaList);
  logger.log(`Found ${labels.length} menu item labels`, labels);

  const listingData: ListingData = {
    requiredProducts: extractRequiredProducts(logger, root),
    optionalProducts: extractOptionalProducts(logger, root),
    appType: extractAppType(metaList, logger),
    publishedDate: extractPublishedDate(metaList, labels, logger),
    version: extractVersion(metaList, labels, logger),
    language: extractLanguages(metaList, logger),
  };

  logger.log('Extracted listing data from DOM', listingData);
  return listingData;
}

// ============================================================================
// MAIN ENTRY POINT
// ============================================================================

/**
 * Standalone entry point for the listing data extractor (deployed as a data element).
 * Extracts listing data from DOM only — no API cache lookup.
 *
 * @param root - Optional DOM root to scope the extraction
 * @param testMode - Set to true for console testing
 */
export function extractListingDataScript(
  root?: Element,
  testMode: boolean = false
): ListingData | null {
  return executeScript(
    {
      scriptName: 'Listing Data',
      testMode,
      testHeaderTitle: 'LISTING DATA EXTRACTOR - TEST MODE',
      onError: (error, logger) => {
        logger.error('Unexpected error extracting listing data:', error);
        return null;
      },
    },
    (logger) => extractListingDataFromDOM(logger, root)
  );
}
