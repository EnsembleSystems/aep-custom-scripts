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

// src/utils/spaElementObserver.ts
var DEFAULT_EXTRACT = (el) => {
  var _a, _b;
  return (_b = (_a = el.textContent) == null ? void 0 : _a.trim()) != null ? _b : "";
};
var DEFAULT_IS_VALID = (value) => value.length > 0;
function emit(config, value, logger) {
  setPartnerStateByKey(config.stateKey, value);
  dispatchCustomEvent(config.eventName, {
    value,
    timestamp: Date.now()
  });
  logger.log(`Dispatched "${config.eventName}" with value: "${value}"`);
  if (config.onEmit) {
    config.onEmit(value);
  }
}
function cancelTimeout(config) {
  if (config.timeoutKey) {
    const id = getPartnerStateByKey(config.timeoutKey);
    if (id !== void 0) {
      clearTimeout(id);
    }
  }
}
function installElementObserver(config, logger) {
  var _a, _b, _c, _d;
  const extract = (_a = config.extractValue) != null ? _a : DEFAULT_EXTRACT;
  const isValid = (_b = config.isValidValue) != null ? _b : DEFAULT_IS_VALID;
  const watchBody = (_c = config.watchBody) != null ? _c : false;
  const disconnectAfterFirst = (_d = config.disconnectAfterFirst) != null ? _d : true;
  const findEl = () => config.findElement ? config.findElement(document) : document.querySelector(config.selector);
  const existingEl = findEl();
  if (existingEl) {
    const existingValue = extract(existingEl);
    if (isValid(existingValue)) {
      logger.log(`Element "${config.selector}" already has valid value at install time`);
      emit(config, existingValue, logger);
      return { success: true, message: "Dispatched immediately", immediateValue: existingValue };
    }
  } else if (!watchBody) {
    logger.warn(`Element "${config.selector}" not found in document`);
    return { success: false, message: `Element "${config.selector}" not found` };
  }
  const observer = new MutationObserver(() => {
    const el = findEl();
    if (!el) return;
    const value = extract(el);
    if (!isValid(value)) {
      logger.log(`Value not yet valid: "${value}"`);
      return;
    }
    logger.log(`Valid value detected: "${value}"`);
    if (disconnectAfterFirst) {
      cancelTimeout(config);
      setPartnerStateByKey(config.observerKey, void 0);
      observer.disconnect();
      logger.log("Observer disconnected after first valid value");
    }
    emit(config, value, logger);
  });
  if (watchBody) {
    observer.observe(document.body, { childList: true, subtree: true });
    logger.log(`MutationObserver installed on document.body watching for "${config.selector}"`);
  } else {
    observer.observe(existingEl, { childList: true });
    logger.log(`MutationObserver installed on "${config.selector}"`);
  }
  setPartnerStateByKey(config.observerKey, observer);
  if (config.timeout && config.timeoutKey) {
    const timeoutId = setTimeout(() => {
      observer.disconnect();
      setPartnerStateByKey(config.observerKey, void 0);
      logger.warn(`Observer timed out after ${config.timeout}ms \u2014 "${config.selector}" not found`);
    }, config.timeout);
    setPartnerStateByKey(config.timeoutKey, timeoutId);
  } else if (config.timeout && !config.timeoutKey) {
    logger.warn("`timeout` is set but `timeoutKey` is missing \u2014 timeout will not be stored");
  }
  return { success: true, message: "Observer installed" };
}

// src/utils/spaPublisherConfig.ts
var SPA_PUBLISHER_NAME_EVENT = "spaPublisherNameChanged";
var PUBLISHER_ELEMENT_SELECTOR = '[data-testid="publisherName-display"]';
var PUBLISHER_MONITOR_TIMEOUT_MS = 1e4;
var INVISIBLE_CHARS = /[\u200B-\u200D\uFEFF]/g;
function isValidPublisherName(name) {
  return name.replace(INVISIBLE_CHARS, "").trim().length > 0;
}
function findPublisherElement(root = document) {
  var _a;
  const byTestId = root.querySelector(PUBLISHER_ELEMENT_SELECTOR);
  if (byTestId) return byTestId;
  const headings = root.querySelectorAll("h4");
  for (let i = 0; i < headings.length; i += 1) {
    if (((_a = headings[i].textContent) == null ? void 0 : _a.trim()) === "Publisher") {
      return headings[i].nextElementSibling;
    }
  }
  return null;
}

// src/utils/validation.ts
function isValidPublisherId(id) {
  if (!id || typeof id !== "string") {
    return false;
  }
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const salesforcePattern = /^[a-z0-9]{15}([a-z0-9]{3})?$/i;
  return uuidPattern.test(id) || salesforcePattern.test(id);
}

// src/utils/url.ts
function splitPath(path) {
  if (!path || typeof path !== "string") {
    return [];
  }
  return path.split("/");
}
function validatePathStructure(segments, structure) {
  if (structure.minSegments && segments.length < structure.minSegments) {
    return false;
  }
  if (structure.requiredSegments) {
    const allMatch = Object.entries(structure.requiredSegments).every(([key, expectedValue]) => {
      const segmentIndex = structure.segments[key];
      if (segmentIndex === void 0) return true;
      return segments[segmentIndex] === expectedValue;
    });
    if (!allMatch) {
      return false;
    }
  }
  return true;
}
function extractPathSegments(path, structure) {
  const segments = splitPath(path);
  if (!validatePathStructure(segments, structure)) {
    return null;
  }
  const result = {};
  Object.entries(structure.segments).forEach(([key, index]) => {
    const value = segments[index];
    if (value) {
      result[key] = value;
    }
  });
  return result;
}
function extractAndValidate(path, structure, segmentKey, validator) {
  const extracted = extractPathSegments(path, structure);
  if (!extracted || !extracted[segmentKey]) {
    return null;
  }
  const value = extracted[segmentKey];
  if (validator && !validator(value)) {
    return null;
  }
  return value;
}
function createPathStructure(type, config) {
  var _a;
  switch (type) {
    case "nested-resource":
      return {
        segments: {
          empty: 0,
          resourceType: 1,
          subtype: 2,
          id: 3,
          name: 4
        },
        minSegments: (_a = config.minSegments) != null ? _a : 4,
        requiredSegments: config.resourceType ? { resourceType: config.resourceType } : void 0
      };
    default:
      throw new Error(`Unsupported path structure type: ${type}`);
  }
}

// src/scripts/data/extractPublisherData.ts
var PUBLISHER_URL_STRUCTURE = createPathStructure("nested-resource", {
  resourceType: "publisher",
  minSegments: 4
});
var PUBLISHER_ELEMENT_SELECTOR2 = 'a[href^="/publisher/"], [to^="/publisher/"]';
function getPublisherUrl(el) {
  return el.getAttribute("href") || el.getAttribute("to") || "";
}
function extractPublisherId(url, logger) {
  const publisherId = extractAndValidate(url, PUBLISHER_URL_STRUCTURE, "id", isValidPublisherId);
  if (!publisherId) {
    logger.log("Invalid or missing publisher ID in URL", url);
    return null;
  }
  return publisherId;
}
var UI_TEXT_PATTERNS = ["view all", "see all", "show more", "see more", "load more"];
var PARTNER_LEVELS = ["platinum", "gold", "silver"];
var INVISIBLE_CHARS2 = /[\u200B-\u200D\uFEFF]/g;
function getPublisherNameFromHeading(logger, root) {
  var _a;
  const headings = (root != null ? root : document).querySelectorAll("h4");
  for (let i = 0; i < headings.length; i += 1) {
    if (((_a = headings[i].textContent) == null ? void 0 : _a.trim()) === "Publisher") {
      const sibling = headings[i].nextElementSibling;
      const text = ((sibling == null ? void 0 : sibling.textContent) || "").replace(INVISIBLE_CHARS2, "").trim();
      if (text) {
        logger.log("Found publisher name via heading", text);
        return text;
      }
    }
  }
  return "";
}
function getPublisherNameFromElement(el) {
  const text = (el.textContent || "").trim();
  if (!text) return "";
  if (UI_TEXT_PATTERNS.includes(text.toLowerCase())) return "";
  return text;
}
function extractPublisherName(elements, logger, root) {
  var _a, _b;
  const byTestId = (root != null ? root : document).querySelector(
    '[data-testid="publisherName-display"]'
  );
  if ((_a = byTestId == null ? void 0 : byTestId.textContent) == null ? void 0 : _a.trim()) {
    logger.log("Found publisher name via data-testid", byTestId.textContent.trim());
    return byTestId.textContent.trim();
  }
  const byLaunchId = (root != null ? root : document).querySelector('[data-launchid="Publisher"]');
  if ((_b = byLaunchId == null ? void 0 : byLaunchId.textContent) == null ? void 0 : _b.trim()) {
    logger.log("Found publisher name via data-launchid", byLaunchId.textContent.trim());
    return byLaunchId.textContent.trim();
  }
  for (let i = 0; i < elements.length; i += 1) {
    const name = getPublisherNameFromElement(elements[i]);
    if (name) {
      logger.log("Found publisher name via element text", name);
      return name;
    }
  }
  logger.log("No publisher name found in DOM");
  return "";
}
function extractPartnerLevel(elements, logger) {
  for (let i = 0; i < elements.length; i += 1) {
    const img = elements[i].querySelector("img");
    if (img) {
      const alt = (img.getAttribute("alt") || "").toLowerCase();
      if (alt) {
        const levelFromAlt = PARTNER_LEVELS.find((level) => alt.includes(level));
        if (levelFromAlt) {
          logger.log("Found partner level via alt text", levelFromAlt);
          return levelFromAlt;
        }
      }
      const src = (img.getAttribute("src") || "").toLowerCase();
      if (src) {
        const levelFromSrc = PARTNER_LEVELS.find((level) => src.includes(level));
        if (levelFromSrc) {
          logger.log("Found partner level via src URL", levelFromSrc);
          return levelFromSrc;
        }
      }
    }
  }
  for (let i = 0; i < elements.length; i += 1) {
    const card = elements[i].closest('[role="region"]');
    if (card) {
      const imgs = card.querySelectorAll("img");
      for (let j = 0; j < imgs.length; j += 1) {
        const alt = (imgs[j].getAttribute("alt") || "").toLowerCase();
        const levelFromAlt = PARTNER_LEVELS.find((level) => alt.includes(level));
        if (levelFromAlt) {
          logger.log("Found partner level via card ancestor img alt text", levelFromAlt);
          return levelFromAlt;
        }
        const src = (imgs[j].getAttribute("src") || "").toLowerCase();
        const levelFromSrc = PARTNER_LEVELS.find((level) => src.includes(level));
        if (levelFromSrc) {
          logger.log("Found partner level via card ancestor img src", levelFromSrc);
          return levelFromSrc;
        }
      }
    }
  }
  logger.log("No partner level found in publisher elements");
  return "";
}
function extractPublisherDataScript(root, testMode = false) {
  return executeScript(
    {
      scriptName: "Publisher Data",
      testMode,
      testHeaderTitle: "PUBLISHER DATA EXTRACTOR - TEST MODE",
      onError: (error, logger) => {
        logger.error("Unexpected error parsing publisher data:", error);
        return null;
      }
    },
    (logger) => {
      logger.log("Searching for publisher elements in DOM");
      const elements = (root != null ? root : document).querySelectorAll(PUBLISHER_ELEMENT_SELECTOR2);
      logger.log(`Found ${elements.length} publisher elements`);
      let publisherId = null;
      for (let i = 0; i < elements.length; i += 1) {
        const url = getPublisherUrl(elements[i]);
        if (url) {
          publisherId = extractPublisherId(url, logger);
          if (publisherId) break;
        }
      }
      if (!publisherId) {
        logger.log("No valid publisher element found \u2014 trying heading fallback");
        const headingName = getPublisherNameFromHeading(logger, root);
        if (headingName) {
          const fallbackData = {
            publisherID: "",
            description: headingName,
            partnerLevel: ""
          };
          logger.log("Found publisher data via heading fallback", fallbackData);
          return fallbackData;
        }
        logger.log("No publisher data could be extracted");
        return null;
      }
      const description = extractPublisherName(elements, logger, root);
      const partnerLevel = extractPartnerLevel(elements, logger);
      const publisherData = {
        publisherID: publisherId,
        description,
        partnerLevel
      };
      logger.log("Found valid publisher data", publisherData);
      return publisherData;
    }
  );
}

// src/utils/publisherDataCache.ts
var CACHE_KEY = "_aep_publisherCache";
var TTL_MS = 30 * 60 * 1e3;
function readMap() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : {};
  } catch (e) {
    return {};
  }
}
function writeMap(map) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch (e) {
  }
}
function prune(map) {
  const cutoff = Date.now() - TTL_MS;
  const fresh = {};
  Object.entries(map).forEach(([k, v]) => {
    if (v && typeof v.ts === "number" && v.ts >= cutoff) {
      fresh[k] = v;
    }
  });
  return fresh;
}
function writePublisherCache(path, data) {
  if (!path || !data) return;
  const map = prune(readMap());
  map[path] = { data, ts: Date.now() };
  writeMap(map);
}

// src/scripts/spa/spaPublisherNameMonitor.ts
var PUBLISHER_MONITOR_CONFIG = {
  selector: PUBLISHER_ELEMENT_SELECTOR,
  findElement: findPublisherElement,
  stateKey: "publisherName",
  hookKey: "publisherMonitorHooked",
  observerKey: "publisherMonitorObserver",
  timeoutKey: "publisherMonitorTimeout",
  eventName: SPA_PUBLISHER_NAME_EVENT,
  watchBody: true,
  isValidValue: isValidPublisherName,
  timeout: PUBLISHER_MONITOR_TIMEOUT_MS,
  disconnectAfterFirst: true,
  onEmit: () => {
    const publisherData = extractPublisherDataScript();
    setPartnerStateByKey("publisherData", publisherData);
    if (publisherData) {
      writePublisherCache(window.location.pathname, publisherData);
    }
  }
};
function spaPublisherNameMonitorScript(testMode = false) {
  return executeScript(
    {
      scriptName: "SPA Publisher Name Monitor",
      testMode,
      testHeaderTitle: "SPA PUBLISHER NAME MONITOR - TEST MODE",
      onError: (error, logger) => {
        logger.error("Error installing publisher name monitor:", error);
        return {
          success: false,
          message: "Failed to install publisher name monitor",
          alreadyHooked: false
        };
      }
    },
    (logger) => {
      const storedUrl = getPartnerStateByKey("publisherMonitorUrl");
      if (storedUrl !== void 0 && storedUrl !== window.location.href) {
        logger.log("URL changed \u2014 resetting publisher monitor state", {
          from: storedUrl,
          to: window.location.href
        });
        setPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.hookKey, void 0);
        setPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.stateKey, void 0);
        setPartnerStateByKey("publisherMonitorUrl", void 0);
        setPartnerStateByKey("publisherData", void 0);
      }
      if (getPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.hookKey)) {
        logger.log("Publisher name observer already installed");
        return {
          success: true,
          message: "Publisher name observer already installed",
          alreadyHooked: true
        };
      }
      const result = installElementObserver(PUBLISHER_MONITOR_CONFIG, logger);
      if (result.success) {
        setPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.hookKey, true);
        setPartnerStateByKey("publisherMonitorUrl", window.location.href);
      }
      return {
        success: result.success,
        message: result.message,
        alreadyHooked: false,
        publisherName: result.immediateValue
      };
    }
  );
}


return spaPublisherNameMonitorScript(TEST_MODE);