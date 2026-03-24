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

// src/utils/dom.ts
function getTextContent(element) {
  var _a;
  if (!element) {
    return "";
  }
  return ((_a = element.textContent) == null ? void 0 : _a.trim()) || "";
}

// src/scripts/data/extractListingData.ts
var DATE_PREFIX = "Published:";
var VERSION_PREFIX = "Version";
var META_LIST_SELECTOR = 'ul[aria-label="meta information"]';
var MENU_ITEM_LABEL_SELECTOR = ".spectrum-Menu-itemLabel";
function extractProductsByHeading(heading, logger) {
  var _a;
  const headings = document.querySelectorAll("h4");
  for (let i = 0; i < headings.length; i += 1) {
    if (((_a = headings[i].textContent) == null ? void 0 : _a.trim()) === heading) {
      const sibling = headings[i].nextElementSibling;
      if (sibling && sibling.tagName === "P") {
        const text = getTextContent(sibling);
        logger.log(`Found ${heading} products`, text);
        return text;
      }
    }
  }
  logger.log(`No ${heading} products section found`);
  return "";
}
function extractOptionalProducts(logger) {
  const byTestId = document.querySelector('[data-testid="supportedProduct-display"]');
  if (byTestId) {
    const text = getTextContent(byTestId);
    if (text) {
      logger.log("Found optional products via data-testid", text);
      return text;
    }
  }
  return extractProductsByHeading("Optional", logger);
}
function extractRequiredProducts(logger) {
  return extractProductsByHeading("Required", logger);
}
function getMenuItemLabels(metaList) {
  const labels = metaList.querySelectorAll(MENU_ITEM_LABEL_SELECTOR);
  const texts = [];
  for (let i = 0; i < labels.length; i += 1) {
    const text = getTextContent(labels[i]);
    if (text) {
      texts.push(text);
    }
  }
  return texts;
}
function extractAppType(metaList, logger) {
  const byTestId = metaList.querySelector('[data-testid="abd-app"]');
  if (byTestId) {
    const label = byTestId.querySelector(MENU_ITEM_LABEL_SELECTOR);
    const text = getTextContent(label);
    if (text) {
      logger.log("Found app type via data-testid", text);
      return text;
    }
  }
  logger.log("No app type found");
  return "";
}
function formatDate(raw) {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return "";
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function extractPublishedDate(metaList, labels, logger) {
  const byTestId = metaList.querySelector('[data-testid="date-display"]');
  if (byTestId) {
    const label = byTestId.querySelector(MENU_ITEM_LABEL_SELECTOR);
    const text = getTextContent(label);
    if (text) {
      const raw = text.replace(DATE_PREFIX, "").trim();
      const date = formatDate(raw);
      logger.log("Found published date via data-testid", date || raw);
      return date || raw;
    }
  }
  for (let i = 0; i < labels.length; i += 1) {
    if (labels[i].startsWith(DATE_PREFIX)) {
      const raw = labels[i].replace(DATE_PREFIX, "").trim();
      const date = formatDate(raw);
      logger.log("Found published date via text scan", date || raw);
      return date || raw;
    }
  }
  logger.log("No published date found");
  return "";
}
function extractVersion(metaList, labels, logger) {
  const byTestId = metaList.querySelector('[data-testid="version-display"]');
  if (byTestId) {
    const label = byTestId.querySelector(MENU_ITEM_LABEL_SELECTOR);
    const text = getTextContent(label);
    if (text) {
      const version = text.replace(/^Version\s*/i, "").trim();
      logger.log("Found version via data-testid", version);
      return version;
    }
  }
  for (let i = 0; i < labels.length; i += 1) {
    if (labels[i].startsWith(VERSION_PREFIX)) {
      const version = labels[i].replace(/^Version\s*/i, "").trim();
      logger.log("Found version via text scan", version);
      return version;
    }
  }
  logger.log("No version found");
  return "";
}
function extractLanguages(metaList, logger) {
  const items = metaList.querySelectorAll("li");
  for (let i = 0; i < items.length; i += 1) {
    const testId = items[i].getAttribute("data-testid") || "";
    if (testId !== "date-display" && testId !== "version-display" && testId !== "abd-app") {
      const label = items[i].querySelector(MENU_ITEM_LABEL_SELECTOR);
      const text = getTextContent(label);
      if (text) {
        const language = text.replace(/\s+and\s+\d+\s+more\s+languages?/i, "").trim();
        logger.log("Found language", language);
        return language;
      }
    }
  }
  logger.log("No languages found");
  return "";
}
function extractListingDataScript(testMode = false) {
  return executeScript(
    {
      scriptName: "Listing Data",
      testMode,
      testHeaderTitle: "LISTING DATA EXTRACTOR - TEST MODE",
      onError: (error, logger) => {
        logger.error("Unexpected error extracting listing data:", error);
        return null;
      }
    },
    (logger) => {
      const metaList = document.querySelector(META_LIST_SELECTOR);
      if (!metaList) {
        logger.log("No meta information list found \u2014 not a listing detail page");
        return null;
      }
      logger.log("Found meta information list");
      const labels = getMenuItemLabels(metaList);
      logger.log(`Found ${labels.length} menu item labels`, labels);
      const listingData = {
        requiredProducts: extractRequiredProducts(logger),
        optionalProducts: extractOptionalProducts(logger),
        appType: extractAppType(metaList, logger),
        publishedDate: extractPublishedDate(metaList, labels, logger),
        version: extractVersion(metaList, labels, logger),
        language: extractLanguages(metaList, logger)
      };
      logger.log("Extracted listing data", listingData);
      return listingData;
    }
  );
}


return extractListingDataScript(TEST_MODE);