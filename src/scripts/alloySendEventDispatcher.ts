/**
 * Alloy Send Event Dispatcher for MEP Personalization
 *
 * Dispatches a CustomEvent named `alloy_sendEvent` on `window` after the
 * AEP Web SDK completes its page view sendEvent. Milo's MEP framework
 * (`getTargetAjoPersonalization` in martech/martech.js) listens for this
 * event to receive Target propositions for content personalization.
 *
 * Also dispatches `alloy_sendEvent_error` if the alloy response is missing
 * or malformed, so MEP can fail fast instead of waiting for its 4-second timeout.
 *
 * USAGE IN ADOBE LAUNCH:
 * ----------------------
 * Rule: "Dispatch alloy_sendEvent for MEP"
 *
 * Event/Trigger:
 *   Extension: AEP Web SDK
 *   Event Type: "Send event complete"
 *   (fires on the initial page view sendEvent)
 *
 * Action:
 *   Extension: Core
 *   Action Type: Custom Code
 *   Language: JavaScript
 *   Paste the built output of this script.
 *
 * The Launch `event` object is passed automatically by the rule action
 * and should contain the alloy response with propositions.
 */

import { executeScript } from '../utils/script.js';
import dispatchCustomEvent from '../utils/customEvent.js';
import type { Logger } from '../utils/logger.js';

// ============================================================================
// CONSTANTS
// ============================================================================

const ALLOY_SEND_EVENT = 'alloy_sendEvent';
const ALLOY_SEND_EVENT_ERROR = 'alloy_sendEvent_error';

// ============================================================================
// TYPES
// ============================================================================

interface AlloyPropositionItem {
  id?: string;
  data?: {
    content?: Record<string, unknown>;
    [key: string]: unknown;
  };
  meta?: Record<string, string>;
  [key: string]: unknown;
}

interface AlloyProposition {
  id?: string;
  scope?: string;
  items?: AlloyPropositionItem[];
  [key: string]: unknown;
}

interface AlloyResponse {
  propositions?: AlloyProposition[];
  decisions?: AlloyProposition[];
  [key: string]: unknown;
}

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Extracts the alloy response from the Launch event object.
 *
 * The Web SDK extension may expose the response at different locations
 * depending on the extension version and event type. This function
 * checks known paths in priority order.
 */
function extractAlloyResponse(event: unknown, logger: Logger): AlloyResponse | null {
  if (!event || typeof event !== 'object') {
    logger.log('Event is not an object');
    return null;
  }

  const evt = event as Record<string, unknown>;

  // Path 1: event.detail (most common — Launch CustomEvent wrapper)
  if (evt.detail && typeof evt.detail === 'object') {
    const detail = evt.detail as Record<string, unknown>;
    if (detail.propositions || detail.decisions) {
      logger.log('Found alloy response at event.detail');
      return detail as AlloyResponse;
    }
  }

  // Path 2: event.result (some Web SDK extension versions)
  if (evt.result && typeof evt.result === 'object') {
    const result = evt.result as Record<string, unknown>;
    if (result.propositions || result.decisions) {
      logger.log('Found alloy response at event.result');
      return result as AlloyResponse;
    }
  }

  // Path 3: direct properties on event (alloy response passed directly)
  if (evt.propositions || evt.decisions) {
    logger.log('Found alloy response directly on event object');
    return evt as AlloyResponse;
  }

  logger.log('No alloy response found in event', {
    eventKeys: Object.keys(evt),
    hasDetail: 'detail' in evt,
    hasResult: 'result' in evt,
  });

  return null;
}

// ============================================================================
// MAIN SCRIPT
// ============================================================================

/**
 * Main entry point — dispatches alloy_sendEvent or alloy_sendEvent_error.
 *
 * @param event - The Launch rule event object containing the alloy response
 * @param testMode - Set to true for console testing, false for AEP deployment
 *
 * USAGE IN LAUNCH RULE ACTION (Send Event Complete):
 * --------------------------------------------------
 * return alloySendEventDispatcherScript(event);
 *
 * TESTING IN BROWSER CONSOLE:
 * ----------------------------
 * alloySendEventDispatcherScript({ detail: { propositions: [...] } }, true);
 */
export default function alloySendEventDispatcherScript(
  event?: unknown,
  testMode: boolean = false
): boolean | null {
  return executeScript(
    {
      scriptName: 'Alloy SendEvent Dispatcher',
      testMode,
      testHeaderTitle: 'ALLOY SENDEVENT DISPATCHER — MEP BRIDGE',
      onError: (error, logger) => {
        logger.error('Error in alloy sendEvent dispatcher:', error);
        dispatchCustomEvent(ALLOY_SEND_EVENT_ERROR, { error });
        return false;
      },
    },
    (logger) => {
      if (!event) {
        logger.warn('No event received — dispatching error event');
        dispatchCustomEvent(ALLOY_SEND_EVENT_ERROR, { reason: 'no-event' });
        return false;
      }

      const alloyResponse = extractAlloyResponse(event, logger);

      if (!alloyResponse) {
        logger.warn('Could not extract alloy response — dispatching error event');
        dispatchCustomEvent(ALLOY_SEND_EVENT_ERROR, { reason: 'no-response' });
        return false;
      }

      const propositionCount = alloyResponse.propositions?.length ?? 0;
      const decisionCount = alloyResponse.decisions?.length ?? 0;

      logger.log('Alloy response extracted', {
        propositions: propositionCount,
        decisions: decisionCount,
      });

      const dispatched = dispatchCustomEvent(ALLOY_SEND_EVENT, { result: alloyResponse });

      if (dispatched) {
        logger.log(`Dispatched '${ALLOY_SEND_EVENT}' on window`);
      } else {
        logger.error(`Failed to dispatch '${ALLOY_SEND_EVENT}'`);
        dispatchCustomEvent(ALLOY_SEND_EVENT_ERROR, { reason: 'dispatch-failed' });
      }

      return dispatched;
    }
  );
}
