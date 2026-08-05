const TEST_MODE = localStorage.getItem('__aep_scripts_debug') === 'true';

// src/utils/dom.ts
function getAttribute(element, attributeName) {
  if (!element) {
    return "";
  }
  return element.getAttribute(attributeName) || "";
}

// src/scripts/data/extractDirectoryListingId.ts
var LISTING_ID_SELECTOR = "[listing-id]";
var LISTING_CARD_SELECTOR = ".cmp-listing-card";
function extractDirectoryListingIdFromCard(cardRoot, logger) {
  if (!cardRoot) {
    logger.log("No directory card root provided, skipping card extraction");
    return null;
  }
  const listingIdEl = cardRoot.querySelector(LISTING_ID_SELECTOR);
  const listingId = getAttribute(listingIdEl, "listing-id");
  if (!listingId) {
    logger.log("No listing-id found in directory card root");
    return null;
  }
  logger.log("Extracted directory listing ID from card", listingId);
  return listingId;
}
function extractDirectoryListingIdFromPage(logger) {
  const listingIdEls = document.querySelectorAll(LISTING_ID_SELECTOR);
  if (listingIdEls.length !== 1) {
    logger.log(
      `Expected exactly 1 listing-id element for detail page, found ${listingIdEls.length}`
    );
    return null;
  }
  const listingIdEl = listingIdEls[0];
  if (listingIdEl.closest(LISTING_CARD_SELECTOR)) {
    logger.log("Found listing-id is inside a directory card, not a detail page");
    return null;
  }
  const listingId = getAttribute(listingIdEl, "listing-id");
  if (!listingId) {
    logger.log("No listing-id value found on detail page element");
    return null;
  }
  logger.log("Extracted directory listing ID from detail page", listingId);
  return listingId;
}


return extractDirectoryListingIdScript(TEST_MODE);