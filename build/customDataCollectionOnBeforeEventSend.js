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

// src/utils/extraction.ts
function extractData(config) {
  var _a, _b, _c;
  const rawValue = config.source();
  if (!rawValue) {
    (_a = config.logger) == null ? void 0 : _a.log(config.notFoundMessage || "No data found");
    return null;
  }
  const parsed = config.parser(rawValue);
  if (!parsed) {
    (_b = config.logger) == null ? void 0 : _b.error(config.errorMessage || "Error parsing data");
    return null;
  }
  if (config.validator && !config.validator(parsed)) {
    (_c = config.logger) == null ? void 0 : _c.error("Data validation failed");
    return null;
  }
  return config.transformer ? config.transformer(parsed) : parsed;
}
function parseJsonObject(value) {
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

// src/utils/cookie.ts
function getCookie(name) {
  var _a;
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) {
    const cookieValue = (_a = parts.pop()) == null ? void 0 : _a.split(";").shift();
    return cookieValue != null ? cookieValue : null;
  }
  return null;
}
function parseJsonCookie(cookieValue) {
  if (!cookieValue) {
    return null;
  }
  try {
    return JSON.parse(decodeURIComponent(cookieValue));
  } catch (e) {
    return null;
  }
}

// src/utils/object.ts
function removeProperties(data, propertiesToRemove) {
  if (data === null || data === void 0) {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map((item) => removeProperties(item, propertiesToRemove));
  }
  if (typeof data === "object") {
    return Object.entries(data).reduce((cleaned, [key, value]) => {
      if (propertiesToRemove.includes(key)) {
        return cleaned;
      }
      return __spreadProps(__spreadValues({}, cleaned), {
        [key]: removeProperties(value, propertiesToRemove)
      });
    }, {});
  }
  return data;
}
function ensureNestedPath(obj, path) {
  const keys = Array.isArray(path) ? path : path.split(".");
  let current = obj;
  keys.forEach((key) => {
    if (!(key in current) || typeof current[key] !== "object" || current[key] === null) {
      current[key] = {};
    }
    current = current[key];
  });
  return current;
}
function setNestedValue(obj, path, value, merge = false) {
  const keys = Array.isArray(path) ? path : path.split(".");
  const lastKey = keys.pop();
  if (!lastKey) return;
  const target = ensureNestedPath(obj, keys);
  if (merge && typeof target[lastKey] === "object" && target[lastKey] !== null && typeof value === "object" && value !== null) {
    target[lastKey] = __spreadValues(__spreadValues({}, target[lastKey]), value);
  } else {
    target[lastKey] = value;
  }
}
function conditionalProperties(condition, properties) {
  return condition ? properties : {};
}
function pickFields(source, fields) {
  return fields.reduce((acc, field) => {
    const value = source[field];
    if (value !== null && value !== void 0 && value !== "") {
      acc[field] = value;
    }
    return acc;
  }, {});
}
function mergeNonNull(...objects) {
  return objects.reduce((acc, obj) => {
    if (!obj) return acc;
    Object.entries(obj).forEach(([key, value]) => {
      if (value !== null && value !== void 0) {
        acc[key] = value;
      }
    });
    return acc;
  }, {});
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
function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasProperty(value, property) {
  return isObject(value) && property in value;
}
function isString(value) {
  return typeof value === "string";
}
function isArray(value) {
  return Array.isArray(value);
}

// src/utils/constants.ts
var DEFAULT_COOKIE_KEYS = ["partner_data", "partner_info"];
var ATTENDEE_STORAGE_KEY = "attendeaseMember";
var EXCHANGE_SESSION_STORAGE_KEY = "adobeid_ims_profile/exchangeweb2/false/AdobeID,additional_info.ownerOrg,additional_info.projectedProductContext,additional_info.roles,adobeio.appregistry.read,adobeio_api,ee.GROUP_ADPEXG,gnav,isv-installation-service.read,isv-installation-service.write,openid,pps.read,read_organizations,service_principals.read,service_principals.write,unified_dev_portal";
var DEVELOPER_SESSION_STORAGE_KEY = "adobeid_ims_profile/adp-dd-web/false/AdobeID,additional_info.projectedProductContext,additional_info.roles,adobeio.appregistry.read,adobeio_api,gnav,openid,read_organizations,read_pc.dma_bullseye,session,uds_read,uds_write";
var IMS_PROFILE_SESSION_STORAGE_KEYS = [
  EXCHANGE_SESSION_STORAGE_KEY,
  DEVELOPER_SESSION_STORAGE_KEY
];

// src/utils/storage.ts
function getStorageItem(key) {
  try {
    const item = localStorage.getItem(key);
    if (!item) {
      return null;
    }
    return JSON.parse(item);
  } catch (e) {
    return null;
  }
}

// src/scripts/data/extractPartnerData.ts
var PROPERTIES_TO_REMOVE = ["latestAgreementAcceptedVersion"];
var MAGE_CACHE_STORAGE_KEY = "mage-cache-storage";
var SESSION_STORAGE_FIELDS = ["email", "first_name", "last_name"];
var BOOLEAN_FIELDS = ["isAdmin", "primaryContact", "latestAgreementAccepted"];
function coerceBooleanFields(data) {
  const result = __spreadValues({}, data);
  BOOLEAN_FIELDS.forEach((field) => {
    if (typeof result[field] === "string") {
      result[field] = result[field] === "true";
    }
  });
  return result;
}
function extractFromCookie(key, logger) {
  return extractData({
    source: () => getCookie(key),
    parser: parseJsonCookie,
    transformer: (data) => {
      const source = hasProperty(data, "DXP") ? data.DXP : data;
      return removeProperties(source, PROPERTIES_TO_REMOVE);
    },
    logger,
    errorMessage: `Error parsing ${key} from cookie`,
    notFoundMessage: `No data in ${key} cookie`
  });
}
function extractFromSessionStorage(key, logger) {
  return extractData({
    source: () => sessionStorage.getItem(key),
    parser: parseJsonObject,
    transformer: (data) => pickFields(data, SESSION_STORAGE_FIELDS),
    logger,
    errorMessage: `Error parsing ${key} from session storage`,
    notFoundMessage: `No data in ${key} session storage`
  });
}
function extractEmailFromStorage() {
  const mageCache = getStorageItem(MAGE_CACHE_STORAGE_KEY);
  const customer = mageCache == null ? void 0 : mageCache.customer;
  const email = customer == null ? void 0 : customer.email;
  return typeof email === "string" && email ? email : null;
}
function extractPartnerDataScript(testMode = false, cookieKeys = DEFAULT_COOKIE_KEYS) {
  return executeScript(
    {
      scriptName: "Partner Data",
      testMode,
      testHeaderTitle: "PARTNER DATA EXTRACTOR - TEST MODE",
      testHeaderExtraInfo: `Cookie Keys: ${cookieKeys.join(", ")}`,
      onError: (error, logger) => {
        logger.error("Unexpected error extracting partner data:", error);
        return null;
      }
    },
    (logger) => {
      const sessionData = IMS_PROFILE_SESSION_STORAGE_KEYS.reduce(
        (found, key) => found != null ? found : extractFromSessionStorage(key, logger),
        null
      );
      const mergedData = cookieKeys.reduce(
        (acc, key) => mergeNonNull(acc, extractFromCookie(key, logger)),
        mergeNonNull(sessionData)
      );
      if (!mergedData.email) {
        const email = extractEmailFromStorage();
        if (email) {
          mergedData.email = email;
          logger.log("Email extracted from mage-cache-storage");
        }
      }
      if (Object.keys(mergedData).length === 0) {
        logger.log("No partner data found in cookies, session storage, or localStorage");
        return null;
      }
      const finalData = coerceBooleanFields(mergedData);
      logger.log("Found partner data", finalData);
      return finalData;
    }
  );
}

// src/utils/dom.ts
function splitAndGet(value, delimiter, index) {
  if (!value || index < 0) {
    return "";
  }
  const parts = value.split(delimiter).map((part) => part.trim());
  return parts[index] || "";
}
function getAttribute(element, attributeName) {
  if (!element) {
    return "";
  }
  return element.getAttribute(attributeName) || "";
}
function getTextContent(element) {
  var _a;
  if (!element) {
    return "";
  }
  return ((_a = element.textContent) == null ? void 0 : _a.trim()) || "";
}
function findInComposedPath(event, predicate) {
  const path = event.composedPath();
  const element = path.find((item) => item instanceof Element && predicate(item));
  return element || null;
}
function createElementMatcher(tagName, className) {
  return (element) => {
    if (tagName && element.tagName.toLowerCase() === tagName.toLowerCase()) {
      return true;
    }
    if (className && element.classList.contains(className)) {
      return true;
    }
    return false;
  };
}
function extractStructuredAttribute(element, attributeName, delimiter, indices) {
  const attrValue = getAttribute(element, attributeName);
  if (!attrValue) {
    return {};
  }
  const result = {};
  Object.entries(indices).forEach(([key, index]) => {
    const value = splitAndGet(attrValue, delimiter, index);
    if (value) {
      result[key] = value;
    }
  });
  return result;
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
function shouldProcessEventType(eventType, skipTypes, logger) {
  if (!eventType) {
    return true;
  }
  if (skipTypes.includes(eventType)) {
    logger == null ? void 0 : logger.log(`Skipping event type: ${eventType}`);
    return false;
  }
  return true;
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
function readPublisherCache(path) {
  if (!path) return null;
  const map = readMap();
  const entry = map[path];
  if (!entry) return null;
  if (Date.now() - entry.ts > TTL_MS) return null;
  return entry.data;
}

// src/utils/url.ts
function isHostnameMatch(pattern) {
  const { hostname } = window.location;
  if (pattern.startsWith("*.")) {
    return hostname.endsWith(pattern.slice(1));
  }
  return hostname === pattern;
}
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

// src/scripts/data/extractImsData.ts
var SELECTED_ORG_KEY = "selectedOrg";
var ORGS_ARR_KEY = "orgsArr";
function extractFromOrgObject(selectedOrg, logger) {
  if (!isObject(selectedOrg) || !isString(selectedOrg.id) || !selectedOrg.id) {
    return null;
  }
  const id = selectedOrg.id;
  const { name } = selectedOrg;
  logger.log("Found IMS data from selectedOrg object", { id, name });
  return { imsID: id, imsName: isString(name) ? name : "" };
}
function findOrgInArray(orgId, logger) {
  const orgsArr = getStorageItem(ORGS_ARR_KEY);
  if (!isArray(orgsArr) || orgsArr.length === 0) {
    logger.log("No orgsArr found in localStorage");
    return null;
  }
  const match = orgsArr.find(
    (org) => isObject(org) && isString(org.orgID) && org.orgID === orgId
  );
  if (!match) {
    logger.log(`No matching org found for ID: ${orgId}`);
    return null;
  }
  logger.log("Found IMS data from orgsArr lookup", {
    orgCode: match.orgCode,
    orgName: match.orgName
  });
  return {
    imsID: isString(match.orgCode) ? match.orgCode : "",
    imsName: isString(match.orgName) ? match.orgName : ""
  };
}
function extractImsDataScript(testMode = false) {
  return executeScript(
    {
      scriptName: "IMS Data",
      testMode,
      testHeaderTitle: "IMS DATA EXTRACTOR - TEST MODE",
      onError: (error, logger) => {
        logger.error("Unexpected error extracting IMS data:", error);
        return null;
      }
    },
    (logger) => {
      const selectedOrg = getStorageItem(SELECTED_ORG_KEY);
      if (selectedOrg === null) {
        logger.log("No selectedOrg found in localStorage");
        return null;
      }
      const fromObject = extractFromOrgObject(selectedOrg, logger);
      if (fromObject) return fromObject;
      if (isString(selectedOrg) && selectedOrg || typeof selectedOrg === "number") {
        const orgId = String(selectedOrg);
        logger.log(`selectedOrg is a string/numeric ID: ${orgId}, looking up in orgsArr`);
        const fromArray = findOrgInArray(orgId, logger);
        if (fromArray) return fromArray;
      }
      logger.log("Unable to resolve IMS data from localStorage");
      return null;
    }
  );
}

// src/scripts/data/extractPublisherData.ts
var PUBLISHER_URL_STRUCTURE = createPathStructure("nested-resource", {
  resourceType: "publisher",
  minSegments: 4
});
var PUBLISHER_ELEMENT_SELECTOR = 'a[href^="/publisher/"], [to^="/publisher/"]';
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
var INVISIBLE_CHARS = /[\u200B-\u200D\uFEFF]/g;
function getPublisherNameFromHeading(logger, root) {
  var _a;
  const headings = (root != null ? root : document).querySelectorAll("h4");
  for (let i = 0; i < headings.length; i += 1) {
    if (((_a = headings[i].textContent) == null ? void 0 : _a.trim()) === "Publisher") {
      const sibling = headings[i].nextElementSibling;
      const text = ((sibling == null ? void 0 : sibling.textContent) || "").replace(INVISIBLE_CHARS, "").trim();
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
      const elements = (root != null ? root : document).querySelectorAll(PUBLISHER_ELEMENT_SELECTOR);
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

// src/utils/listingDataCache.ts
var CACHE_KEY2 = "_aep_listingCache";
var TTL_MS2 = 30 * 60 * 1e3;
function readMap2() {
  try {
    const raw = localStorage.getItem(CACHE_KEY2);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : {};
  } catch (e) {
    return {};
  }
}
function writeMap2(map) {
  try {
    localStorage.setItem(CACHE_KEY2, JSON.stringify(map));
  } catch (e) {
  }
}
function prune2(map) {
  const cutoff = Date.now() - TTL_MS2;
  const fresh = {};
  Object.entries(map).forEach(([k, v]) => {
    if (v && typeof v.ts === "number" && v.ts >= cutoff) {
      fresh[k] = v;
    }
  });
  return fresh;
}
function writeListingCache(path, data) {
  if (!path || !data) return;
  const map = prune2(readMap2());
  map[path] = { data, ts: Date.now() };
  writeMap2(map);
}
function readListingCache(path) {
  if (!path) return null;
  const map = readMap2();
  const entry = map[path];
  if (!entry) return null;
  if (Date.now() - entry.ts > TTL_MS2) return null;
  return entry.data;
}

// src/scripts/callbacks/customDataCollectionOnBeforeEventSend.ts
var SELECTORS = {
  CARD_TITLE: ".card-title",
  PARTNER_CARDS: ".partner-cards",
  FIRST_LINK: "a"
};
var ATTRIBUTES = {
  DAA_LH: "daa-lh",
  DAA_LL: "daa-ll"
};
var CARD_TYPES = {
  TAG_NAME: "single-partner-card",
  CLASS_NAME: "card-wrapper"
};
var WRAPPER_CLASS = "dx-card-collection-wrapper";
var CONTENT_TYPE = "partner_card";
var DAA_LH_INDICES = {
  POSITION: 0,
  CONTENT_ID: 2
};
var CHECKOUT_SELECTORS = {
  PAYMENT_METHOD_RADIO: 'input[name="payment[method]"]:checked',
  CART_ITEMS_CONTAINER: "ol.minicart-items",
  CART_ITEM: "li.product-item",
  PRODUCT_NAME: ".product-item-name"
};
var MAGE_CACHE_STORAGE_KEY2 = "mage-cache-storage";
var isPartnerCard = createElementMatcher(CARD_TYPES.TAG_NAME, CARD_TYPES.CLASS_NAME);
var isCardWrapper = createElementMatcher(void 0, WRAPPER_CLASS);
function extractWrapperContext(wrapper, logger) {
  if (!wrapper.parentElement) {
    logger.warn("Wrapper has no parent element, sectionID will be empty");
  }
  const sectionID = getAttribute(wrapper.parentElement, ATTRIBUTES.DAA_LH);
  const partnerCardsElement = wrapper.querySelector(SELECTORS.PARTNER_CARDS);
  const filterContext = getAttribute(partnerCardsElement, ATTRIBUTES.DAA_LH);
  if (!sectionID) {
    logger.warn("Wrapper missing sectionID (parent daa-lh attribute)");
  }
  return { sectionID, filterContext };
}
function extractCardMetadata(cardElement) {
  const metadata = extractStructuredAttribute(cardElement, ATTRIBUTES.DAA_LH, "|", {
    contentID: DAA_LH_INDICES.CONTENT_ID,
    position: DAA_LH_INDICES.POSITION
  });
  return {
    contentID: metadata.contentID || "",
    position: metadata.position || ""
  };
}
function extractCardTitle(cardElement, logger) {
  const cardTitleElement = cardElement.querySelector(SELECTORS.CARD_TITLE);
  const cardTitle = getTextContent(cardTitleElement);
  if (!cardTitle) {
    logger.error("Card title not found in light DOM");
    return null;
  }
  return cardTitle;
}
function extractCtaText(cardElement) {
  const firstLink = cardElement.querySelector(SELECTORS.FIRST_LINK);
  return getAttribute(firstLink, ATTRIBUTES.DAA_LL);
}
function extractLinkDaaLl(event, logger) {
  logger.log("extractLinkDaaLl called with event", event);
  if (!event) {
    logger.log("No event provided, returning empty string");
    return "";
  }
  const hasDaaLl = (el) => !!el.getAttribute(ATTRIBUTES.DAA_LL);
  const labelSource = findInComposedPath(event, hasDaaLl);
  logger.log("Found daa-ll source element", labelSource);
  const daaLlValue = getAttribute(labelSource, ATTRIBUTES.DAA_LL);
  logger.log("daa-ll value", daaLlValue);
  return daaLlValue;
}
function isPlaceOrderClick(event) {
  var _a;
  if (!event) return false;
  const isPlaceOrderButton = createElementMatcher("button", "action");
  const button = findInComposedPath(event, isPlaceOrderButton);
  if (!button) return false;
  const hasCheckoutClass = button.classList.contains("checkout");
  const hasPlaceOrderText = (_a = button.textContent) == null ? void 0 : _a.toLowerCase().includes("place order");
  return hasCheckoutClass && !!hasPlaceOrderText;
}
function extractPaymentType(logger) {
  const checkedRadio = document.querySelector(
    CHECKOUT_SELECTORS.PAYMENT_METHOD_RADIO
  );
  if (!checkedRadio) {
    logger.log("No payment method selected");
    return "";
  }
  const label = document.querySelector(`label[for="${checkedRadio.id}"]`);
  const rawPaymentType = getTextContent(label) || checkedRadio.value;
  const paymentType = rawPaymentType.startsWith("Invoice") ? "Invoice" : "Credit Card";
  logger.log("Extracted payment type", paymentType);
  return paymentType;
}
function extractCartItemsFromStorage(logger) {
  var _a, _b;
  const cacheData = getStorageItem(MAGE_CACHE_STORAGE_KEY2);
  if (!((_b = (_a = cacheData == null ? void 0 : cacheData.cart) == null ? void 0 : _a.items) == null ? void 0 : _b.length)) {
    return null;
  }
  const cartItems = cacheData.cart.items.map((item) => ({
    type: item.product_type || "",
    quantity: Number(item.qty) || 0,
    productID: item.product_id || "",
    productName: item.product_name || "",
    SKU: item.product_sku || "",
    url: item.product_url || "",
    price: Number(item.product_price_value) || 0
  }));
  logger.log("Extracted cart items from localStorage", cartItems);
  return cartItems;
}
function extractCartItemsFromDOM(logger) {
  const itemElements = document.querySelectorAll(
    `${CHECKOUT_SELECTORS.CART_ITEMS_CONTAINER} ${CHECKOUT_SELECTORS.CART_ITEM}`
  );
  if (!itemElements.length) {
    logger.log("No cart items found in DOM");
    return [];
  }
  const cartItems = [];
  itemElements.forEach((item) => {
    const nameElement = item.querySelector(CHECKOUT_SELECTORS.PRODUCT_NAME);
    const productName = getTextContent(nameElement);
    if (productName) {
      cartItems.push({
        type: "",
        quantity: 0,
        productID: "",
        productName,
        SKU: "",
        url: "",
        price: 0
      });
    }
  });
  logger.log("Extracted cart items from DOM (fallback)", cartItems);
  return cartItems;
}
function extractCartItems(logger) {
  const storageItems = extractCartItemsFromStorage(logger);
  if (storageItems) {
    return storageItems;
  }
  logger.log("localStorage extraction failed, falling back to DOM");
  return extractCartItemsFromDOM(logger);
}
function extractCheckoutData(event, logger) {
  if (!isPlaceOrderClick(event)) {
    return null;
  }
  logger.log("Place Order button clicked, extracting checkout data");
  const paymentType = extractPaymentType(logger);
  const itemsInCart = extractCartItems(logger);
  if (!paymentType && !itemsInCart.length) {
    logger.warn("Could not extract checkout data");
    return null;
  }
  const checkoutData = {
    paymentType,
    itemsInCart
  };
  logger.log("Extracted checkout data", checkoutData);
  return checkoutData;
}
function extractCardCtxFromElement(cardElement, sectionID, filterContext, logger) {
  if (!cardElement) {
    logger.error("Card element is required");
    return null;
  }
  const { contentID, position } = extractCardMetadata(cardElement);
  const cardTitle = extractCardTitle(cardElement, logger);
  if (!cardTitle) {
    return null;
  }
  const ctaText = extractCtaText(cardElement);
  const result = {
    cardTitle,
    contentID,
    contentType: CONTENT_TYPE,
    ctaText,
    filterContext,
    name: cardTitle,
    position,
    sectionID
  };
  logger.log("Extracted card context", result);
  return result;
}
function extractCardMetadataFromEvent(event, logger) {
  logger.log("Extracting card metadata from event.composedPath()");
  const cardElement = findInComposedPath(event, isPartnerCard);
  if (!cardElement) {
    logger.log("Event did not occur within a partner card");
    return null;
  }
  logger.log("Found partner card element in composed path", cardElement);
  const wrapper = findInComposedPath(event, isCardWrapper);
  if (!wrapper) {
    logger.log("No wrapper found in composed path");
    return null;
  }
  logger.log("Found wrapper element in composed path", wrapper);
  const { sectionID, filterContext } = extractWrapperContext(wrapper, logger);
  const cardContext = extractCardCtxFromElement(cardElement, sectionID, filterContext, logger);
  if (!cardContext) {
    logger.warn("Failed to extract card context");
    return null;
  }
  return cardContext;
}
function extractCardCollectionFromEvent(event, logger) {
  if (!event) {
    logger.log("No event provided, skipping card collection extraction");
    return null;
  }
  const cardCollection = extractCardMetadataFromEvent(event, logger);
  if (cardCollection) {
    logger.log("Extracted card collection from event", cardCollection);
  } else {
    logger.log("No card collection found in event (click was not on a partner card)");
  }
  return cardCollection;
}
function extractEventDataFromGlobal(logger) {
  var _a, _b;
  const eventData = (_b = (_a = window._adobePartners) == null ? void 0 : _a.eventData) == null ? void 0 : _b.apiResponse;
  if (!eventData) {
    logger.log("No event data in window._adobePartners");
    return null;
  }
  logger.log("Found event data from global state", eventData);
  return eventData;
}
function extractAttendeeData(logger) {
  const data = getStorageItem(ATTENDEE_STORAGE_KEY);
  if (!data) {
    logger.log("No attendee data in localStorage");
    return null;
  }
  logger.log("Found attendee data", data);
  return data;
}
function customDataCollectionOnBeforeEventSendScript(content, event, testMode = false, cookieKeys = DEFAULT_COOKIE_KEYS) {
  return executeScript(
    {
      scriptName: "Before Send Callback",
      testMode,
      testHeaderTitle: "BEFORE SEND EVENT CALLBACK - TEST MODE",
      testHeaderExtraInfo: `Cookie Keys: ${cookieKeys.join(", ")}`,
      onError: (error, logger) => {
        logger.error("Unexpected error in before send callback:", error);
        return content;
      }
    },
    (logger) => {
      var _a, _b, _c, _d, _e, _f;
      logEventInfo(event, logger);
      const pageName = document.title;
      logger.log("Extracted page name", pageName);
      if (pageName) {
        setNestedValue(content, "xdm.web.webPageDetails.name", pageName, true);
        setNestedValue(content, "xdm.web.webPageDetails.viewName", pageName, true);
      }
      const cardRoot = event ? (_b = (_a = event.target) == null ? void 0 : _a.closest('[role="region"]')) != null ? _b : void 0 : void 0;
      const directoryCardRoot = event ? (_d = (_c = event.target) == null ? void 0 : _c.closest('[data-testid="cmp-listing-card"]')) != null ? _d : void 0 : void 0;
      const isLink = createElementMatcher("a");
      const clickedLink = event ? findInComposedPath(event, isLink) : null;
      const appPath = clickedLink ? getAttribute(clickedLink, "href") : window.location.pathname;
      const partnerData = extractPartnerDataScript(testMode, cookieKeys);
      logger.log("Extracted partner data from cookie", partnerData);
      if (!shouldProcessEventType((_e = content.xdm) == null ? void 0 : _e.eventType, ["web.webpagedetails.pageViews"], logger)) {
        const listingData2 = (_f = readListingCache(window.location.pathname)) != null ? _f : extractListingDataFromDetailPage(logger);
        logger.log("Extracted listing data", listingData2);
        const directoryListingId2 = extractDirectoryListingIdFromPage(logger);
        logger.log("Extracted directory listing ID", directoryListingId2);
        setNestedValue(
          content,
          "xdm._adobepartners",
          mergeNonNull(
            { partnerData },
            conditionalProperties(listingData2 !== null, { listingData: listingData2 }),
            conditionalProperties(directoryListingId2 !== null, { directoryListingId: directoryListingId2 })
          ),
          true
        );
        return content;
      }
      const imsData = extractImsDataScript(testMode);
      logger.log("Extracted IMS data from localStorage", imsData);
      let publisherData = extractPublisherDataScript(cardRoot, testMode);
      if (publisherData) {
        const writeKey = clickedLink ? (() => {
          try {
            return new URL(appPath, window.location.origin).pathname;
          } catch (e) {
            return window.location.pathname;
          }
        })() : window.location.pathname;
        writePublisherCache(writeKey, publisherData);
        logger.log("Cached publisher data for later events", { writeKey, publisherData });
      } else {
        const cached = readPublisherCache(window.location.pathname);
        if (cached) {
          publisherData = cached;
          logger.log("Using cached publisher data from localStorage", publisherData);
        }
      }
      logger.log("Extracted publisher data", publisherData);
      const listingData = extractListingDataFromCard(cardRoot != null ? cardRoot : null, logger);
      if (listingData) {
        const writeKey = clickedLink ? (() => {
          try {
            return new URL(appPath, window.location.origin).pathname;
          } catch (e) {
            return window.location.pathname;
          }
        })() : window.location.pathname;
        writeListingCache(writeKey, listingData);
        logger.log("Cached listing data for later page view", { writeKey, listingData });
      }
      logger.log("Extracted listing data", listingData);
      const directoryListingId = extractDirectoryListingIdFromCard(directoryCardRoot, logger);
      logger.log("Extracted directory listing ID", directoryListingId);
      const cardCollection = extractCardCollectionFromEvent(event, logger);
      const linkClickLabel = extractLinkDaaLl(event, logger) || content.linkName || "";
      if (linkClickLabel) {
        logger.log("Extracted link daa-ll", linkClickLabel);
      }
      const checkout = extractCheckoutData(event, logger);
      const isAdobeEventsPage = isHostnameMatch("*.adobeevents.com");
      const eventData = isAdobeEventsPage ? extractEventDataFromGlobal(logger) : null;
      const attendeeData = isAdobeEventsPage ? extractAttendeeData(logger) : null;
      setNestedValue(
        content,
        "xdm._adobepartners",
        mergeNonNull(
          { partnerData },
          conditionalProperties(imsData !== null, {
            IMS: imsData
          }),
          conditionalProperties(cardCollection !== null, { cardCollection }),
          conditionalProperties(linkClickLabel !== "", { linkClickLabel }),
          conditionalProperties(checkout !== null, { Checkout: checkout }),
          conditionalProperties(eventData !== null, { eventData }),
          conditionalProperties(attendeeData !== null, { attendeeData }),
          conditionalProperties(publisherData !== null, {
            publisherData
          }),
          conditionalProperties(listingData !== null, { listingData }),
          conditionalProperties(directoryListingId !== null, { directoryListingId })
        ),
        true
      );
      return content;
    }
  );
}


return customDataCollectionOnBeforeEventSendScript(content, event, TEST_MODE);