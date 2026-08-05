/**
 * Directory Listing ID Extractor for Adobe Experience Platform (AEP)
 *
 * Captures the `listing-id` attribute rendered on the Adobe Solution
 * Partner Directory (/s/directory/solution). Distinct from
 * extractListingData.ts, which extracts unrelated Exchange marketplace
 * metadata (appId/appName/publisherName/firstProduct).
 *
 * Two extraction strategies:
 * 1. extractDirectoryListingIdFromCard — browse-grid card click, scoped to
 *    the clicked [data-testid="cmp-listing-card"]
 * 2. extractDirectoryListingIdFromPage — detail page pageView, guarded to
 *    avoid matching the browse grid's multiple cards
 */

import { getAttribute } from '../../utils/dom.js';
import { createLogger } from '../../utils/logger.js';

const LISTING_ID_SELECTOR = '[listing-id]';
const LISTING_CARD_SELECTOR = '.cmp-listing-card';

/**
 * Extracts the listing-id from a browse-grid card element.
 * Returns null if cardRoot is not provided or no [listing-id] element is
 * found inside it (click was not on a directory listing card).
 */
export function extractDirectoryListingIdFromCard(
  cardRoot: Element | null | undefined,
  logger: ReturnType<typeof createLogger>
): string | null {
  if (!cardRoot) {
    logger.log('No directory card root provided, skipping card extraction');
    return null;
  }

  const listingIdEl = cardRoot.querySelector(LISTING_ID_SELECTOR);
  const listingId = getAttribute(listingIdEl, 'listing-id');

  if (!listingId) {
    logger.log('No listing-id found in directory card root');
    return null;
  }

  logger.log('Extracted directory listing ID from card', listingId);
  return listingId;
}

/**
 * Extracts the listing-id from a detail page.
 *
 * Guarded against the browse grid: only returns a value when exactly one
 * [listing-id] element exists on the page AND it has no .cmp-listing-card
 * ancestor. The browse grid renders one [listing-id] per card (all nested
 * in .cmp-listing-card); the detail page renders exactly one, standalone.
 */
export function extractDirectoryListingIdFromPage(
  logger: ReturnType<typeof createLogger>
): string | null {
  const listingIdEls = document.querySelectorAll(LISTING_ID_SELECTOR);

  if (listingIdEls.length !== 1) {
    logger.log(
      `Expected exactly 1 listing-id element for detail page, found ${listingIdEls.length}`
    );
    return null;
  }

  const listingIdEl = listingIdEls[0];
  if (listingIdEl.closest(LISTING_CARD_SELECTOR)) {
    logger.log('Found listing-id is inside a directory card, not a detail page');
    return null;
  }

  const listingId = getAttribute(listingIdEl, 'listing-id');
  if (!listingId) {
    logger.log('No listing-id value found on detail page element');
    return null;
  }

  logger.log('Extracted directory listing ID from detail page', listingId);
  return listingId;
}
