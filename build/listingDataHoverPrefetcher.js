const TEST_MODE = localStorage.getItem('__aep_scripts_debug') === 'true';

var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));

// src/utils/logger.ts
var Logger = class {
  constructor(prefix, isTestMode) {
    this.prefix = prefix;
    this.isTestMode = isTestMode;
  }
  get debug() {
    return this.isTestMode;
  }
  log(message, data) {
    if (this.debug) {
      console.log(`${this.prefix} ${message}`, data != null ? data : "");
    }
  }
  error(message, data) {
    console.error(`${this.prefix} ${message}`, data != null ? data : "");
  }
  warn(message, data) {
    console.warn(`${this.prefix} ${message}`, data != null ? data : "");
  }
  /**
   * Prints a test mode header with separator lines
   * Only outputs if testMode is enabled
   */
  testHeader(title, extraInfo) {
    if (!this.isTestMode) {
      return;
    }
    const separator = "=".repeat(80);
    console.debug(separator);
    console.debug(title);
    console.debug(separator);
    if (extraInfo !== void 0) {
      console.debug(extraInfo);
      console.debug(separator);
    }
  }
  /**
   * Prints test mode result output with separator lines
   * Only outputs if testMode is enabled
   */
  testResult(result) {
    if (!this.isTestMode) {
      return;
    }
    const separator = "=".repeat(80);
    console.debug(separator);
    console.debug("RESULT:");
    console.debug(separator);
    if (typeof result === "string") {
      console.debug(result);
    } else {
      console.debug(JSON.stringify(result, null, 2));
    }
    console.debug(separator);
  }
  /**
   * Prints additional test mode info
   * Only outputs if testMode is enabled
   */
  testInfo(message, data) {
    if (!this.isTestMode) {
      return;
    }
    if (data !== void 0) {
      console.debug(message, data);
    } else {
      console.debug(message);
    }
  }
};
function createLogger(scriptName, isTestMode) {
  const prefix = isTestMode ? `[${scriptName} Test]` : `[AEP ${scriptName}]`;
  return new Logger(prefix, isTestMode);
}

// src/utils/script.ts
function executeScript(config, execute) {
  const logger = createLogger(config.scriptName, config.testMode);
  try {
    logger.testHeader(config.testHeaderTitle, config.testHeaderExtraInfo);
    const result = execute(logger);
    logger.testResult(result);
    if (!config.testMode) {
      if (config.onSuccess) {
        config.onSuccess(result, logger);
      } else {
        logger.log("Script completed successfully", result);
      }
    }
    return result;
  } catch (error) {
    if (config.onError) {
      return config.onError(error, logger);
    }
    logger.error("Unexpected error in script:", error);
    return null;
  }
}

// src/utils/globalState.ts
function ensurePartnerNamespace() {
  if (!window._adobePartners) {
    window._adobePartners = {};
  }
  return window._adobePartners;
}
function getPartnerState(key) {
  var _a;
  return (_a = window._adobePartners) == null ? void 0 : _a[key];
}
function setPartnerState(key, value) {
  const ns = ensurePartnerNamespace();
  ns[key] = value;
}

// src/scripts/data/listingDataApiInterceptor.ts
function formatDate(raw) {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return void 0;
  }
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function toListingData(app) {
  var _a, _b, _c, _d;
  const rawDate = typeof app.publishedDate === "string" ? app.publishedDate : void 0;
  return {
    requiredProducts: (_a = app.hostApps) != null ? _a : [],
    optionalProducts: (_b = app.optionalProducts) != null ? _b : [],
    appType: (_c = app.appType) != null ? _c : "",
    publishedDate: rawDate ? formatDate(rawDate) : void 0,
    version: (_d = app.version) != null ? _d : "",
    language: ""
  };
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

// src/scripts/data/listingDataHoverPrefetcher.ts
var FETCH_TIMEOUT_MS = 5e3;
async function prefetchListingForAppId(appId, logger) {
  var _a, _b;
  const existing = (_a = getPartnerState("listingDataCache")) == null ? void 0 : _a[appId];
  if (existing) {
    logger.log(`App ${appId} already cached, skipping prefetch`);
    return;
  }
  const apiBaseUrl = getPartnerState("listingDataApiBaseUrl");
  if (!apiBaseUrl) {
    logger.log("No API base URL stored yet, cannot prefetch");
    return;
  }
  const requestInit = getPartnerState("listingDataApiRequestInit");
  if (!requestInit) {
    logger.log("No stored request init yet, cannot prefetch (interceptor has not fired)");
    return;
  }
  const url = `${apiBaseUrl}/myxchng/v2/apps/${appId}`;
  logger.log(`Prefetching listing data for app: ${appId}`, url);
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const response = await fetch(url, __spreadProps(__spreadValues({}, requestInit), { signal: controller.signal }));
    clearTimeout(timeoutId);
    if (!response.ok) {
      logger.log(`Prefetch request failed: ${response.status}`);
      return;
    }
    const data = await response.json();
    const apps = data == null ? void 0 : data.apps;
    if (!Array.isArray(apps) || apps.length === 0) {
      logger.log("No apps found in prefetch response");
      return;
    }
    const cache = (_b = getPartnerState("listingDataCache")) != null ? _b : {};
    cache[appId] = toListingData(apps[0]);
    setPartnerState("listingDataCache", cache);
    logger.log(`Prefetched and cached listing data for app: ${appId}`, cache[appId]);
  } catch (error) {
    logger.log("Prefetch error (ignored)", error);
  }
}
function onMouseEnter(event, logger) {
  const target = event.target;
  if (!target) return;
  const link = target.closest("a");
  if (!link) return;
  const href = link.getAttribute("href");
  if (!href) return;
  const appId = extractAppIdFromPath(href);
  if (!appId) return;
  prefetchListingForAppId(appId, logger);
}
function installHoverPrefetcher(logger) {
  if (getPartnerState("listingDataHoverPrefetcherHooked")) {
    logger.log("Hover prefetcher already installed, skipping");
    return;
  }
  document.addEventListener("mouseenter", (event) => onMouseEnter(event, logger), true);
  setPartnerState("listingDataHoverPrefetcherHooked", true);
  logger.log("Hover prefetcher installed");
}
function listingDataHoverPrefetcherScript(testMode = false) {
  executeScript(
    {
      scriptName: "Listing Data Hover Prefetcher",
      testMode,
      testHeaderTitle: "LISTING DATA HOVER PREFETCHER - TEST MODE",
      onError: (error, logger) => {
        logger.error("Failed to install hover prefetcher:", error);
        return null;
      }
    },
    (logger) => {
      installHoverPrefetcher(logger);
      return null;
    }
  );
}


return listingDataHoverPrefetcherScript(TEST_MODE);