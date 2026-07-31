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

// src/utils/customEvent.ts
function dispatchCustomEvent(eventName, detail) {
  try {
    const event = new CustomEvent(eventName, {
      detail,
      bubbles: true,
      cancelable: false
    });
    window.dispatchEvent(event);
    return true;
  } catch (error) {
    console.error(`Failed to dispatch ${eventName} event:`, error);
    return false;
  }
}

// src/scripts/alloySendEventDispatcher.ts
var ALLOY_SEND_EVENT = "alloy_sendEvent";
var ALLOY_SEND_EVENT_ERROR = "alloy_sendEvent_error";
function extractAlloyResponse(event, logger) {
  if (!event || typeof event !== "object") {
    logger.log("Event is not an object");
    return null;
  }
  const evt = event;
  if (evt.detail && typeof evt.detail === "object") {
    const detail = evt.detail;
    if (detail.propositions || detail.decisions) {
      logger.log("Found alloy response at event.detail");
      return detail;
    }
  }
  if (evt.result && typeof evt.result === "object") {
    const result = evt.result;
    if (result.propositions || result.decisions) {
      logger.log("Found alloy response at event.result");
      return result;
    }
  }
  if (evt.propositions || evt.decisions) {
    logger.log("Found alloy response directly on event object");
    return evt;
  }
  logger.log("No alloy response found in event", {
    eventKeys: Object.keys(evt),
    hasDetail: "detail" in evt,
    hasResult: "result" in evt
  });
  return null;
}
function alloySendEventDispatcherScript(event, testMode = false) {
  return executeScript(
    {
      scriptName: "Alloy SendEvent Dispatcher",
      testMode,
      testHeaderTitle: "ALLOY SENDEVENT DISPATCHER \u2014 MEP BRIDGE",
      onError: (error, logger) => {
        logger.error("Error in alloy sendEvent dispatcher:", error);
        dispatchCustomEvent(ALLOY_SEND_EVENT_ERROR, { error });
        return false;
      }
    },
    (logger) => {
      var _a, _b, _c, _d;
      if (!event) {
        logger.warn("No event received \u2014 dispatching error event");
        dispatchCustomEvent(ALLOY_SEND_EVENT_ERROR, { reason: "no-event" });
        return false;
      }
      const alloyResponse = extractAlloyResponse(event, logger);
      if (!alloyResponse) {
        logger.warn("Could not extract alloy response \u2014 dispatching error event");
        dispatchCustomEvent(ALLOY_SEND_EVENT_ERROR, { reason: "no-response" });
        return false;
      }
      const propositionCount = (_b = (_a = alloyResponse.propositions) == null ? void 0 : _a.length) != null ? _b : 0;
      const decisionCount = (_d = (_c = alloyResponse.decisions) == null ? void 0 : _c.length) != null ? _d : 0;
      logger.log("Alloy response extracted", {
        propositions: propositionCount,
        decisions: decisionCount
      });
      const dispatched = dispatchCustomEvent(ALLOY_SEND_EVENT, { result: alloyResponse });
      if (dispatched) {
        logger.log(`Dispatched '${ALLOY_SEND_EVENT}' on window`);
      } else {
        logger.error(`Failed to dispatch '${ALLOY_SEND_EVENT}'`);
        dispatchCustomEvent(ALLOY_SEND_EVENT_ERROR, { reason: "dispatch-failed" });
      }
      return dispatched;
    }
  );
}


return alloySendEventDispatcherScript(event, TEST_MODE);