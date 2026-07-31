/**
 * Shared configuration for SPA publisher name tracking scripts
 *
 * Centralizes all SPA publisher constants, types, and helpers
 * to ensure consistency across spaPublisherNameMonitor and spaPublisherNameTracker.
 */

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/**
 * Custom event detail for SPA publisher name detection
 * This is the shared contract between the publisher monitor (producer)
 * and the publisher name tracker (consumer).
 */
export interface PublisherNameDetail {
  /** The detected publisher name */
  publisherName: string;
  /** Timestamp of the detection */
  timestamp: number;
}

// ============================================================================
// CONSTANTS
// ============================================================================

/**
 * Custom event name dispatched when a publisher name is detected
 * @constant
 */
export const SPA_PUBLISHER_NAME_EVENT = 'spaPublisherNameChanged';

/**
 * Direct call event name for triggering the publisher name beacon
 * @constant
 */
export const SPA_PUBLISHER_NAME_COMMIT_EVENT = 'spaPublisherNameCommit';

/**
 * CSS selector for the publisher name display element
 * @constant
 */
export const PUBLISHER_ELEMENT_SELECTOR = '[data-testid="publisherName-display"]';

/**
 * Timeout in milliseconds before the observer disconnects if no publisher name is found
 * @constant
 */
export const PUBLISHER_MONITOR_TIMEOUT_MS = 10_000;

/**
 * Debounce delay in milliseconds for publisher name tracking
 * @constant
 */
export const DEBOUNCE_DELAY = 300;

// ============================================================================
// HELPERS
// ============================================================================

// Zero-width characters React renders as placeholders before real text loads:
// U+200B zero-width space, U+200C zero-width non-joiner, U+200D zero-width
// joiner, U+FEFF byte-order mark.
const INVISIBLE_CHARS = /[\u200B-\u200D\uFEFF]/g;

/**
 * Checks if a publisher name is non-empty and usable. Strings containing only
 * zero-width placeholder characters are treated as empty so the monitor keeps
 * watching until React swaps them out for real text.
 *
 * @param name - The publisher name to validate
 * @returns true if the name is valid
 */
export function isValidPublisherName(name: string): boolean {
  return name.replace(INVISIBLE_CHARS, '').trim().length > 0;
}

/**
 * Locates the publisher-name element across page types:
 *   1. Regular app detail pages — `[data-testid="publisherName-display"]`
 *   2. Integration detail pages — `<h4>Publisher</h4>` followed by a sibling
 *      element whose text is the publisher name. CSS has no `:contains()`,
 *      so we scan h4s manually.
 * Returns the element whose `textContent` is the publisher name, or null.
 */
export function findPublisherElement(root: ParentNode = document): Element | null {
  const byTestId = root.querySelector(PUBLISHER_ELEMENT_SELECTOR);
  if (byTestId) return byTestId;

  const headings = root.querySelectorAll('h4');
  for (let i = 0; i < headings.length; i += 1) {
    if (headings[i].textContent?.trim() === 'Publisher') {
      return headings[i].nextElementSibling;
    }
  }
  return null;
}
