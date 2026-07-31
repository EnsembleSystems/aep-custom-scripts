/**
 * Listing Data Extractor for Adobe Experience Platform (AEP)
 *
 * Two extraction strategies — same 4-field output shape for both:
 *
 * 1. extractListingDataFromCard — browse-page card DOM (scoped to [role="region"])
 * 2. extractListingDataFromDetailPage — detail page DOM + URL
 *
 * The before-event-send callback uses card extraction when a card root is
 * available, falling back to detail page extraction for direct loads.
 */

import { getTextContent } from '../../utils/dom.js';
import { createLogger } from '../../utils/logger.js';
import type { ListingData } from '../../types/index.js';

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
 * cc-type apps are not supported by the appregistry detail endpoint so they are
 * excluded. browse and integrations are category/listing URLs, not detail pages.
 */
const APP_ID_PATH_INDEX = 3;
const APP_TYPE_PATH_INDEX = 2;
const APPS_PATH_PREFIX = '/apps/';
const APP_ID_REGEX = /^[a-zA-Z0-9]+$/;
const EXCLUDED_APP_TYPES = new Set(['cc', 'browse', 'integrations']);

/**
 * Extracts the app ID from a URL path like /apps/ec/602632/autodx-3izw1.
 * Returns null if the path does not match the expected pattern or app type is unsupported.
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
// CARD EXTRACTION (browse-page clicks)
// ============================================================================

/**
 * Extracts the first visible product name from the card footer.
 * The product name is the first text node of the span that follows
 * button[aria-label="supported item"] inside [data-testid="app-card-footer"].
 */
function extractFirstProductFromCard(cardRoot: Element): string {
  const footer = cardRoot.querySelector('[data-testid="app-card-footer"]');
  if (!footer) return '';

  // When a product icon is rendered, it appears as button[aria-label="supported item"]
  // immediately before the span containing the product name text.
  const supportedItemBtn = footer.querySelector('button[aria-label="supported item"]');
  if (supportedItemBtn) {
    const productSpan = supportedItemBtn.nextElementSibling;
    if (productSpan) {
      for (let i = 0; i < productSpan.childNodes.length; i += 1) {
        const node = productSpan.childNodes[i];
        if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent?.trim();
          if (text) return text;
        }
      }
    }
  }

  // Fallback: no icon button present — product name is a text node inside a span in the footer.
  return Array.from(footer.querySelectorAll('span')).reduce<string>((found, span) => {
    if (found) return found;
    return Array.from(span.childNodes).reduce<string>((inner, node) => {
      if (inner) return inner;
      if (node.nodeType === Node.TEXT_NODE) return node.textContent?.trim() ?? '';
      return '';
    }, '');
  }, '');
}

/**
 * Extracts listing data from a browse-page card element.
 * Returns null if cardRoot is not provided or the app link is not found
 * (indicating the click was not on an app card).
 */
export function extractListingDataFromCard(
  cardRoot: Element | null | undefined,
  logger: ReturnType<typeof createLogger>
): ListingData | null {
  if (!cardRoot) {
    logger.log('No card root provided, skipping card extraction');
    return null;
  }

  const appLink = cardRoot.querySelector<HTMLAnchorElement>('a[data-launchid][href^="/apps/"]');
  if (!appLink) {
    logger.log('No app link found in card root');
    return null;
  }

  const appName = getTextContent(appLink);
  const appId = extractAppIdFromPath(appLink.getAttribute('href') ?? '') ?? '';
  logger.log('Extracted app name and ID from card', { appName, appId });

  const publisherLink = cardRoot.querySelector<HTMLAnchorElement>(
    'a[data-launchid][href^="/publisher/"]'
  );
  const publisherName = getTextContent(publisherLink);
  logger.log('Extracted publisher name from card', publisherName);

  const firstProduct = extractFirstProductFromCard(cardRoot);
  logger.log('Extracted first product from card', firstProduct);

  const listingData: ListingData = { appName, publisherName, appId, firstProduct };
  logger.log('Extracted listing data from card', listingData);
  return listingData;
}

// ============================================================================
// DETAIL PAGE EXTRACTION (direct loads / page views)
// ============================================================================

/**
 * Extracts listing data from a detail page DOM and URL.
 * Returns null if not on a detail page (no app ID in the current URL path).
 *
 * Selectors target [data-testid="app-details-header-flex"]:
 *   appName    — h3 inside the header
 *   publisherName — span sibling immediately after the h3's wrapper div
 *   firstProduct  — first comma-separated value in [data-testid="supportedProduct-display"]
 */
export function extractListingDataFromDetailPage(
  logger: ReturnType<typeof createLogger>
): ListingData | null {
  const appId = extractAppIdFromPath(window.location.pathname);
  if (!appId) {
    logger.log('Not on a detail page (no app ID in URL), skipping detail extraction');
    return null;
  }

  const h3 = document.querySelector<HTMLElement>('[data-testid="app-details-header-flex"] h3');
  const appName = getTextContent(h3);
  logger.log('Extracted app name from h3', appName);

  const publisherEl = document.querySelector<HTMLElement>('[data-testid="publisherName-display"]');
  const publisherName = getTextContent(publisherEl);
  logger.log('Extracted publisher name from detail DOM', publisherName);

  const productDisplay = document.querySelector<HTMLElement>(
    '[data-testid="supportedProduct-display"]'
  );
  const firstProduct =
    (getTextContent(productDisplay) ?? '')
      .split(',')
      .map((s) => s.trim())
      .find(Boolean) ?? '';
  logger.log('Extracted first product from detail DOM', firstProduct);

  const listingData: ListingData = { appName, publisherName, appId, firstProduct };
  logger.log('Extracted listing data from detail page', listingData);
  return listingData;
}
