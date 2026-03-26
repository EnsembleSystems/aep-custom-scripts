/**
 * Publisher Data Extractor for Adobe Experience Platform (AEP)
 *
 * Extracts publisher ID, name, and partner level by parsing DOM links.
 * Looks for <a> tags with href starting with "/publisher/"
 * Returns an object matching the publisherData XDM schema.
 */

import { executeScript } from '../../utils/script.js';
import type { Logger } from '../../utils/logger.js';
import { isValidPublisherId } from '../../utils/validation.js';
import { extractAndValidate, createPathStructure } from '../../utils/url.js';
import type { PublisherData } from '../../types/index.js';

// URL structure configuration for publisher links
// Example: "/publisher/cc/2c4c7552-2bb9-4541-b625-04721319c07b/picture-instruments"
const PUBLISHER_URL_STRUCTURE = createPathStructure('nested-resource', {
  resourceType: 'publisher',
  minSegments: 4,
});

/**
 * Extracts publisher ID from href
 * Example: "/publisher/cc/2c4c7552-2bb9-4541-b625-04721319c07b/picture-instruments"
 * Returns: "2c4c7552-2bb9-4541-b625-04721319c07b" (between 3rd and 4th slash)
 */
function extractPublisherId(href: string, logger: Logger): string | null {
  const publisherId = extractAndValidate(href, PUBLISHER_URL_STRUCTURE, 'id', isValidPublisherId);

  if (!publisherId) {
    logger.log('Invalid or missing publisher ID in URL', href);
    return null;
  }

  return publisherId;
}

// Generic UI text patterns that are not publisher names
const UI_TEXT_PATTERNS = ['view all', 'see all', 'show more', 'see more', 'load more'];

// Known partner tier levels (ordered by precedence)
const PARTNER_LEVELS = ['platinum', 'gold', 'silver'];

/**
 * Checks if link text is a publisher name vs generic UI text (e.g. "View all").
 * Returns the trimmed name or empty string if it looks like UI text.
 */
function getPublisherNameFromLink(link: HTMLAnchorElement): string {
  const text = (link.textContent || '').trim();
  if (!text) return '';
  if (UI_TEXT_PATTERNS.includes(text.toLowerCase())) return '';
  return text;
}

/**
 * Extracts publisher name from the page using multiple strategies:
 * 1. data-testid="publisherName-display" (may be stripped in prod)
 * 2. data-launchid="Publisher"
 * 3. Scan publisher links for one with a real name (not "View all" etc.)
 */
function extractPublisherName(
  links: NodeListOf<HTMLAnchorElement>,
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

  // Strategy 3: find a publisher link whose text is a name, not UI text
  for (let i = 0; i < links.length; i += 1) {
    const name = getPublisherNameFromLink(links[i]);
    if (name) {
      logger.log('Found publisher name via link text', name);
      return name;
    }
  }

  logger.log('No publisher name found in DOM');
  return '';
}

/**
 * Extracts partner level from a badge image inside publisher links.
 * Scans all publisher links for an img with a recognizable partner badge.
 * Strategy 1: Parse img alt text (e.g., "Gold Digital Experience Partner" → "gold")
 * Strategy 2: Parse img src URL (e.g., "partner-badges/gold-v2.svg" → "gold")
 */
function extractPartnerLevel(links: NodeListOf<HTMLAnchorElement>, logger: Logger): string {
  for (let i = 0; i < links.length; i += 1) {
    const img = links[i].querySelector<HTMLImageElement>('img');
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

  // Strategy 3: badge is outside the publisher link (listing page)
  // Walk up to the card root [role="region"] and scan all imgs there
  for (let i = 0; i < links.length; i += 1) {
    const card = links[i].closest('[role="region"]');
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

  logger.log('No partner level found in publisher links');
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
      logger.log('Searching for publisher links in DOM');

      const links = (root ?? document).querySelectorAll<HTMLAnchorElement>(
        'a[href^="/publisher/"]'
      );
      logger.log(`Found ${links.length} publisher links`);

      let publisherId: string | null = null;

      // Find the first valid publisher ID from any link
      for (let i = 0; i < links.length; i += 1) {
        const href = links[i].getAttribute('href');
        if (href) {
          publisherId = extractPublisherId(href, logger);
          if (publisherId) break;
        }
      }

      if (!publisherId) {
        logger.log('No valid publisher link found in DOM');
        return null;
      }

      const description = extractPublisherName(links, logger, root);
      const partnerLevel = extractPartnerLevel(links, logger);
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
