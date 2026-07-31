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

// src/utils/events.ts
function logEventInfo(event, logger, additionalInfo) {
  if (!event) {
    logger.log("No event object provided");
    return;
  }
  const eventInfo = {
    type: "type" in event ? event.type : "unknown",
    isTrusted: "isTrusted" in event ? event.isTrusted : void 0
  };
  if (event instanceof Event && "composedPath" in event && typeof event.composedPath === "function") {
    eventInfo.composedPath = event.composedPath();
  }
  if (additionalInfo) {
    Object.assign(eventInfo, additionalInfo);
  }
  logger.log("Event information", eventInfo);
}
function isMeaningfulClickEvent(content, logger) {
  if (!content.clickedElement) {
    logger == null ? void 0 : logger.log("Clicked element is missing");
    return false;
  }
  const { linkType, linkRegion } = content;
  if ((linkType == null ? void 0 : linkType.toLowerCase()) === "exit") {
    return true;
  }
  if ((linkRegion == null ? void 0 : linkRegion.toLowerCase()) === "main") {
    const el = content.clickedElement;
    const isAnchorOrButton = el instanceof Element && (el.tagName === "A" || el.tagName === "BUTTON" || !!el.closest("a, button"));
    if (!isAnchorOrButton) {
      logger == null ? void 0 : logger.log(
        `Ghost click detected \u2014 linkRegion is "${linkRegion}" and clicked element is not an anchor or button, ignoring`
      );
      return false;
    }
  }
  return true;
}
function isValidUserEvent(event, logger) {
  if (!event) {
    logger == null ? void 0 : logger.log("Event is missing");
    return false;
  }
  if ("isTrusted" in event && !event.isTrusted) {
    logger == null ? void 0 : logger.log("Event is not trusted (programmatic)");
    return false;
  }
  return true;
}

// src/utils/dom.ts
function findInComposedPath(event, predicate) {
  const path = event.composedPath();
  const element = path.find((item) => item instanceof Element && predicate(item));
  return element || null;
}

// src/utils/globalState.ts
function ensurePartnerNamespace() {
  if (!window._adobePartners) {
    window._adobePartners = {};
  }
  return window._adobePartners;
}
function getPartnerStateByKey(key) {
  var _a;
  return (_a = window._adobePartners) == null ? void 0 : _a[key];
}
function setPartnerStateByKey(key, value) {
  const ns = ensurePartnerNamespace();
  ns[key] = value;
}

// src/scripts/callbacks/customDataCollectionOnFilterClickCallback.ts
var DAA_LL = "daa-ll";
var LAST_LINK_CLICK_STATE_KEY = "lastLinkClick";
var DUPLICATE_CLICK_WINDOW_MS = 500;
function customDataCollectionOnFilterClickCallbackScript(content, event, testMode = false) {
  return executeScript(
    {
      scriptName: "Filter Click Callback",
      testMode,
      testHeaderTitle: "FILTER CLICK CALLBACK - TEST MODE",
      onError: (error, logger) => {
        logger.error("Unexpected error in filter click callback:", error);
        return false;
      }
    },
    (logger) => {
      logger.testInfo("Provided content object", content);
      logEventInfo(event, logger);
      if (!isValidUserEvent(event, logger)) {
        return false;
      }
      if (!isMeaningfulClickEvent(content, logger)) {
        return false;
      }
      if (event) {
        logger.log("\u2705 Event is trusted (genuine user click)", {
          isTrusted: event.isTrusted,
          type: event.type
        });
        if (!content.linkName) {
          const labelSource = findInComposedPath(event, (el) => !!el.getAttribute(DAA_LL));
          if (labelSource) {
            content.linkName = labelSource.getAttribute(DAA_LL) || "";
            logger.log("Recovered linkName from composed path daa-ll", content.linkName);
          }
        }
        const clickKey = `${content.linkUrl}|${content.linkName}`;
        const lastClick = getPartnerStateByKey(LAST_LINK_CLICK_STATE_KEY);
        const now = Date.now();
        if (lastClick && lastClick.key === clickKey && now - lastClick.ts < DUPLICATE_CLICK_WINDOW_MS) {
          logger.log("Duplicate link click suppressed within dedup window", {
            clickKey,
            elapsed: now - lastClick.ts
          });
          return false;
        }
        setPartnerStateByKey(LAST_LINK_CLICK_STATE_KEY, { key: clickKey, ts: now });
        if (testMode) {
          logger.testResult({
            shouldProcess: true,
            reason: "Event is trusted",
            eventType: event.type,
            isTrusted: event.isTrusted
          });
        }
      }
      return true;
    }
  );
}


return customDataCollectionOnFilterClickCallbackScript(content, event, TEST_MODE);