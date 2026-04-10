const TEST_MODE = localStorage.getItem('__aep_scripts_debug') === 'true';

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

// src/utils/searchConfig.ts
var DEBOUNCE_DELAY = 300;
var SEARCH_TRACKING_EVENT = "searchCommit";
var SEARCH_SOURCES = {
  ENTRY: "entry",
  DYNAMIC: "url",
  FILTER: "filter"
};

// src/utils/satellite.ts
function fireSatelliteEvent(eventName, logger, testMode) {
  if (window._satellite && typeof window._satellite.track === "function") {
    logger.log(`Triggering _satellite.track("${eventName}")`);
    window._satellite.track(eventName);
    return true;
  }
  const message = testMode ? "_satellite.track() not available (normal in test mode)" : "_satellite.track() not available - ensure AEP Launch is loaded";
  logger.warn(message);
  return false;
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

// src/scripts/aepTrackEventHandler.ts
function aepTrackEventHandlerScript(event, testMode = false) {
  return executeScript(
    {
      scriptName: "Custom AEP Track Event",
      testMode,
      testHeaderTitle: "CUSTOM AEP TRACK EVENT - TEST MODE",
      onError: (error, logger) => {
        logger.error("Unexpected error in custom AEP track event script:", error);
        return null;
      }
    },
    (logger) => {
      var _a;
      if (!event) {
        logger.log("No event received");
        return null;
      }
      const aepEvent = event;
      logger.log("AEP Track Event received", {
        type: aepEvent.$type,
        detail: aepEvent.detail
      });
      const { detail } = aepEvent;
      if ((detail == null ? void 0 : detail.eventType) !== "search") {
        logger.log("Ignoring non-search event type", detail == null ? void 0 : detail.eventType);
        return null;
      }
      const metadata = (_a = detail == null ? void 0 : detail.metadata) != null ? _a : {};
      const eventFilters = Array.isArray(metadata.filters) ? metadata.filters : [];
      const eventTerm = typeof metadata.term === "string" ? metadata.term : "";
      logger.log("Extracted search event data", { term: eventTerm, filters: eventFilters });
      if (eventTerm.trim() === "" && eventFilters.length === 0) {
        logger.log("Ignoring empty search event (no term and no filters)");
        return null;
      }
      const payload = {
        term: eventTerm,
        filters: eventFilters.length > 0 ? { caasFilters: eventFilters } : {},
        source: SEARCH_SOURCES.FILTER
      };
      setPartnerState("searchPayload", payload);
      logger.log("Stored search payload", payload);
      const existingTimer = getPartnerState("searchEventTimer");
      if (existingTimer) {
        clearTimeout(existingTimer);
        logger.log("Cleared existing search event timer");
      }
      setPartnerState(
        "searchEventTimer",
        setTimeout(() => {
          fireSatelliteEvent(SEARCH_TRACKING_EVENT, logger, testMode);
        }, DEBOUNCE_DELAY)
      );
      logger.log(`Search event debounced (${DEBOUNCE_DELAY}ms)`);
      return null;
    }
  );
}


return aepTrackEventHandlerScript(event, TEST_MODE);