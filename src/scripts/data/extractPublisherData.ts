/**
 * Publisher Data Extractor for Adobe Experience Platform (AEP)
 *
 * Extracts publisher ID, name, and partner level by parsing DOM elements
 * that link to a publisher page. Matches both <a href="/publisher/..."> (regular
 * cards) and elements with a React-Router-style to="/publisher/..." attribute
 * (integration cards).
 *
 * Returns an object matching the publisherData XDM schema.
 */

import { executeScript } from '../../utils/script.js';
import type { Logger } from '../../utils/logger.js';
import { isValidPublisherId } from '../../utils/validation.js';
import { extractAndValidate, createPathStructure } from '../../utils/url.js';
import type { PublisherData } from '../../types/index.js';

// URL structure configuration for publisher links
// Example: "/publisher/cc/2c4c7552-2bb9-4541-b625-04721319c07b/picture-instruments"
// Example: "/publisher/integrations/0011O00002BBUU0QAP/dropbox"
const PUBLISHER_URL_STRUCTURE = createPathStructure('nested-resource', {
  resourceType: 'publisher',
  minSegments: 4,
});

// Selector matching anchors and React-Router-style elements that point to a publisher.
// Integration cards render as <div to="/publisher/integrations/..."> rather than <a>.
const PUBLISHER_ELEMENT_SELECTOR = 'a[href^="/publisher/"], [to^="/publisher/"]';

/**
 * Reads the publisher URL from either an `href` (anchors) or `to` attribute
 * (React-Router-style div on integration cards). Returns empty string if neither.
 */
function getPublisherUrl(el: Element): string {
  return el.getAttribute('href') || el.getAttribute('to') || '';
}

/**
 * Extracts publisher ID from a publisher URL.
 * Example: "/publisher/cc/2c4c7552-2bb9-4541-b625-04721319c07b/picture-instruments"
 * Returns: "2c4c7552-2bb9-4541-b625-04721319c07b" (between 3rd and 4th slash)
 */
function extractPublisherId(url: string, logger: Logger): string | null {
  const publisherId = extractAndValidate(url, PUBLISHER_URL_STRUCTURE, 'id', isValidPublisherId);

  if (!publisherId) {
    logger.log('Invalid or missing publisher ID in URL', url);
    return null;
  }

  return publisherId;
}

// Generic UI text patterns that are not publisher names
const UI_TEXT_PATTERNS = ['view all', 'see all', 'show more', 'see more', 'load more'];

// Known partner tier levels (ordered by precedence)
const PARTNER_LEVELS = ['platinum', 'gold', 'silver'];

// Zero-width characters React uses as placeholders before real text loads.
// U+200B zero-width space, U+200C zero-width non-joiner, U+200D zero-width
// joiner, U+FEFF byte-order mark. Strings containing only these are empty.
const INVISIBLE_CHARS = /[\u200B-\u200D\uFEFF]/g;

/**
 * Integration detail pages render the publisher as plain text under an
 * <h4>Publisher</h4> heading (no link). Returns the trimmed text content of
 * the heading's nextElementSibling, or '' if no matching heading is found
 * or if the sibling contains only invisible placeholder characters.
 */
function getPublisherNameFromHeading(logger: Logger, root?: Element): string {
  const headings = (root ?? document).querySelectorAll<HTMLElement>('h4');
  for (let i = 0; i < headings.length; i += 1) {
    if (headings[i].textContent?.trim() === 'Publisher') {
      const sibling = headings[i].nextElementSibling;
      const text = (sibling?.textContent || '').replace(INVISIBLE_CHARS, '').trim();
      if (text) {
        logger.log('Found publisher name via heading', text);
        return text;
      }
    }
  }
  return '';
}

/**
 * Checks if the element's text is a publisher name vs generic UI text (e.g. "View all").
 * Returns the trimmed name or empty string if it looks like UI text.
 */
function getPublisherNameFromElement(el: Element): string {
  const text = (el.textContent || '').trim();
  if (!text) return '';
  if (UI_TEXT_PATTERNS.includes(text.toLowerCase())) return '';
  return text;
}

/**
 * Extracts publisher name from the page using multiple strategies:
 * 1. data-testid="publisherName-display" (may be stripped in prod)
 * 2. data-launchid="Publisher"
 * 3. Scan publisher elements for one with a real name (not "View all" etc.)
 */
function extractPublisherName(
  elements: NodeListOf<Element>,
  logger: Logger,
  root?: Element
): string {
  // Strategy 1: data-testid
  const byTestId = (root ?? document).querySelector<HTMLElement>(
    '[data-testid="publisherName-display"]'
  );
  if (byTestId?.textContent?.trim()) {
    logger.log('Found publisher name via data-testid', byTestId.textContent.trim());
    return byTestId.textContent.trim();
  }

  // Strategy 2: data-launchid
  const byLaunchId = (root ?? document).querySelector<HTMLElement>('[data-launchid="Publisher"]');
  if (byLaunchId?.textContent?.trim()) {
    logger.log('Found publisher name via data-launchid', byLaunchId.textContent.trim());
    return byLaunchId.textContent.trim();
  }

  // Strategy 3: find a publisher element whose text is a name, not UI text
  for (let i = 0; i < elements.length; i += 1) {
    const name = getPublisherNameFromElement(elements[i]);
    if (name) {
      logger.log('Found publisher name via element text', name);
      return name;
    }
  }

  logger.log('No publisher name found in DOM');
  return '';
}

/**
 * Extracts partner level from a badge image inside publisher elements.
 * Scans all publisher elements for an img with a recognizable partner badge.
 * Strategy 1: Parse img alt text (e.g., "Gold Digital Experience Partner" → "gold")
 * Strategy 2: Parse img src URL (e.g., "partner-badges/gold-v2.svg" → "gold")
 */
function extractPartnerLevel(elements: NodeListOf<Element>, logger: Logger): string {
  for (let i = 0; i < elements.length; i += 1) {
    const img = elements[i].querySelector<HTMLImageElement>('img');
    if (img) {
      // Strategy 1: alt text
      const alt = (img.getAttribute('alt') || '').toLowerCase();
      if (alt) {
        const levelFromAlt = PARTNER_LEVELS.find((level) => alt.includes(level));
        if (levelFromAlt) {
          logger.log('Found partner level via alt text', levelFromAlt);
          return levelFromAlt;
        }
      }

      // Strategy 2: src URL filename
      const src = (img.getAttribute('src') || '').toLowerCase();
      if (src) {
        const levelFromSrc = PARTNER_LEVELS.find((level) => src.includes(level));
        if (levelFromSrc) {
          logger.log('Found partner level via src URL', levelFromSrc);
          return levelFromSrc;
        }
      }
    }
  }

  // Strategy 3: badge is outside the publisher element (listing page)
  // Walk up to the card root [role="region"] and scan all imgs there
  for (let i = 0; i < elements.length; i += 1) {
    const card = elements[i].closest('[role="region"]');
    if (card) {
      const imgs = card.querySelectorAll<HTMLImageElement>('img');
      for (let j = 0; j < imgs.length; j += 1) {
        const alt = (imgs[j].getAttribute('alt') || '').toLowerCase();
        const levelFromAlt = PARTNER_LEVELS.find((level) => alt.includes(level));
        if (levelFromAlt) {
          logger.log('Found partner level via card ancestor img alt text', levelFromAlt);
          return levelFromAlt;
        }
        const src = (imgs[j].getAttribute('src') || '').toLowerCase();
        const levelFromSrc = PARTNER_LEVELS.find((level) => src.includes(level));
        if (levelFromSrc) {
          logger.log('Found partner level via card ancestor img src', levelFromSrc);
          return levelFromSrc;
        }
      }
    }
  }

  logger.log('No partner level found in publisher elements');
  return '';
}

/**
 * Main entry point for the publisher data extractor
 * @param testMode - Set to true for console testing, false for AEP deployment
 */
export function extractPublisherDataScript(
  root?: Element,
  testMode: boolean = false
): PublisherData | null {
  return executeScript(
    {
      scriptName: 'Publisher Data',
      testMode,
      testHeaderTitle: 'PUBLISHER DATA EXTRACTOR - TEST MODE',
      onError: (error, logger) => {
        logger.error('Unexpected error parsing publisher data:', error);
        return null;
      },
    },
    (logger) => {
      logger.log('Searching for publisher elements in DOM');

      const elements = (root ?? document).querySelectorAll<Element>(PUBLISHER_ELEMENT_SELECTOR);
      logger.log(`Found ${elements.length} publisher elements`);

      let publisherId: string | null = null;

      // Find the first valid publisher ID from any element
      for (let i = 0; i < elements.length; i += 1) {
        const url = getPublisherUrl(elements[i]);
        if (url) {
          publisherId = extractPublisherId(url, logger);
          if (publisherId) break;
        }
      }

      if (!publisherId) {
        logger.log('No valid publisher element found — trying heading fallback');
        const headingName = getPublisherNameFromHeading(logger, root);
        if (headingName) {
          const fallbackData: PublisherData = {
            publisherID: '',
            description: headingName,
            partnerLevel: '',
          };
          logger.log('Found publisher data via heading fallback', fallbackData);
          return fallbackData;
        }
        logger.log('No publisher data could be extracted');
        return null;
      }

      const description = extractPublisherName(elements, logger, root);
      const partnerLevel = extractPartnerLevel(elements, logger);
      const publisherData: PublisherData = {
        publisherID: publisherId,
        description,
        partnerLevel,
      };
      logger.log('Found valid publisher data', publisherData);
      return publisherData;
    }
  );
}
