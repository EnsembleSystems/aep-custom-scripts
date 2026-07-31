const TEST_MODE = localStorage.getItem('__aep_scripts_debug') === 'true';

// src/utils/dom.ts
function getTextContent(element) {
  var _a;
  if (!element) {
    return "";
  }
  return ((_a = element.textContent) == null ? void 0 : _a.trim()) || "";
}

// src/scripts/data/extractListingData.ts
var APP_ID_PATH_INDEX = 3;
var APP_TYPE_PATH_INDEX = 2;
var APPS_PATH_PREFIX = "/apps/";
var APP_ID_REGEX = /^[a-zA-Z0-9]+$/;
var EXCLUDED_APP_TYPES = /* @__PURE__ */ new Set(["cc", "browse", "integrations"]);
function extractAppIdFromPath(path) {
  if (!path || !path.startsWith(APPS_PATH_PREFIX)) return null;
  const segments = path.split("/");
  const type = segments[APP_TYPE_PATH_INDEX];
  const appId = segments[APP_ID_PATH_INDEX];
  if (!appId || !APP_ID_REGEX.test(appId) || EXCLUDED_APP_TYPES.has(type)) return null;
  return appId;
}
function extractFirstProductFromCard(cardRoot) {
  var _a;
  const footer = cardRoot.querySelector('[data-testid="app-card-footer"]');
  if (!footer) return "";
  const supportedItemBtn = footer.querySelector('button[aria-label="supported item"]');
  if (supportedItemBtn) {
    const productSpan = supportedItemBtn.nextElementSibling;
    if (productSpan) {
      for (let i = 0; i < productSpan.childNodes.length; i += 1) {
        const node = productSpan.childNodes[i];
        if (node.nodeType === Node.TEXT_NODE) {
          const text = (_a = node.textContent) == null ? void 0 : _a.trim();
          if (text) return text;
        }
      }
    }
  }
  return Array.from(footer.querySelectorAll("span")).reduce((found, span) => {
    if (found) return found;
    return Array.from(span.childNodes).reduce((inner, node) => {
      var _a2, _b;
      if (inner) return inner;
      if (node.nodeType === Node.TEXT_NODE) return (_b = (_a2 = node.textContent) == null ? void 0 : _a2.trim()) != null ? _b : "";
      return "";
    }, "");
  }, "");
}
function extractListingDataFromCard(cardRoot, logger) {
  var _a, _b;
  if (!cardRoot) {
    logger.log("No card root provided, skipping card extraction");
    return null;
  }
  const appLink = cardRoot.querySelector('a[data-launchid][href^="/apps/"]');
  if (!appLink) {
    logger.log("No app link found in card root");
    return null;
  }
  const appName = getTextContent(appLink);
  const appId = (_b = extractAppIdFromPath((_a = appLink.getAttribute("href")) != null ? _a : "")) != null ? _b : "";
  logger.log("Extracted app name and ID from card", { appName, appId });
  const publisherLink = cardRoot.querySelector(
    'a[data-launchid][href^="/publisher/"]'
  );
  const publisherName = getTextContent(publisherLink);
  logger.log("Extracted publisher name from card", publisherName);
  const firstProduct = extractFirstProductFromCard(cardRoot);
  logger.log("Extracted first product from card", firstProduct);
  const listingData = { appName, publisherName, appId, firstProduct };
  logger.log("Extracted listing data from card", listingData);
  return listingData;
}
function extractListingDataFromDetailPage(logger) {
  var _a, _b;
  const appId = extractAppIdFromPath(window.location.pathname);
  if (!appId) {
    logger.log("Not on a detail page (no app ID in URL), skipping detail extraction");
    return null;
  }
  const h3 = document.querySelector('[data-testid="app-details-header-flex"] h3');
  const appName = getTextContent(h3);
  logger.log("Extracted app name from h3", appName);
  const publisherEl = document.querySelector('[data-testid="publisherName-display"]');
  const publisherName = getTextContent(publisherEl);
  logger.log("Extracted publisher name from detail DOM", publisherName);
  const productDisplay = document.querySelector(
    '[data-testid="supportedProduct-display"]'
  );
  const firstProduct = (_b = ((_a = getTextContent(productDisplay)) != null ? _a : "").split(",").map((s) => s.trim()).find(Boolean)) != null ? _b : "";
  logger.log("Extracted first product from detail DOM", firstProduct);
  const listingData = { appName, publisherName, appId, firstProduct };
  logger.log("Extracted listing data from detail page", listingData);
  return listingData;
}


return extractListingDataScript(TEST_MODE);