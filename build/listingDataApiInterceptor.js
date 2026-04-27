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
var API_URL_PATTERN = /\/myxchng\/v2\/apps/;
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
function installFetchInterceptor(logger) {
  if (getPartnerState("listingDataInterceptorHooked")) {
    logger.log("Fetch interceptor already installed, skipping");
    return;
  }
  const originalFetch = window.fetch;
  window.fetch = function interceptedFetch(input, init) {
    let url;
    if (typeof input === "string") {
      url = input;
    } else if (input instanceof URL) {
      url = input.href;
    } else {
      url = input.url;
    }
    if (!API_URL_PATTERN.test(url)) {
      return originalFetch.call(this, input, init);
    }
    if (!getPartnerState("listingDataApiBaseUrl")) {
      try {
        setPartnerState("listingDataApiBaseUrl", new URL(url).origin);
      } catch (e) {
      }
    }
    if (!getPartnerState("listingDataApiRequestInit") && init) {
      setPartnerState("listingDataApiRequestInit", __spreadProps(__spreadValues({}, init), { body: void 0, signal: void 0 }));
    }
    return originalFetch.call(this, input, init);
  };
  setPartnerState("listingDataInterceptorHooked", true);
  logger.log("Fetch interceptor installed for appregistry API");
}
function listingDataApiInterceptorScript(testMode = false) {
  executeScript(
    {
      scriptName: "Listing Data API Interceptor",
      testMode,
      testHeaderTitle: "LISTING DATA API INTERCEPTOR - TEST MODE",
      onError: (error, logger) => {
        logger.error("Failed to install listing data interceptor:", error);
        return null;
      }
    },
    (logger) => {
      installFetchInterceptor(logger);
      return null;
    }
  );
}


return listingDataApiInterceptorScript(TEST_MODE);