import { executeScript } from '../utils/script.js';
import { SEARCH_SOURCES, SEARCH_TRACKING_EVENT, DEBOUNCE_DELAY } from '../utils/searchConfig.js';
import { fireSatelliteEvent } from '../utils/satellite.js';
import { getPartnerState, setPartnerState } from '../utils/globalState.js';
import type { SearchPayload } from '../utils/searchUrlParser.js';

interface AepSearchEventMetadata {
  filters?: string[];
  term?: string;
}

interface AepSearchEventDetail {
  appName?: string;
  eventType?: string;
  metadata?: AepSearchEventMetadata;
  timestamp?: number;
}

interface AepSearchEvent {
  $type: string;
  detail: AepSearchEventDetail;
}

export default function aepTrackEventHandlerScript(event?: Event, testMode: boolean = false): null {
  return executeScript(
    {
      scriptName: 'Custom AEP Track Event',
      testMode,
      testHeaderTitle: 'CUSTOM AEP TRACK EVENT - TEST MODE',
      onError: (error, logger) => {
        logger.error('Unexpected error in custom AEP track event script:', error);
        return null;
      },
    },
    (logger) => {
      if (!event) {
        logger.log('No event received');
        return null;
      }

      const aepEvent = event as unknown as AepSearchEvent;
      logger.log('AEP Track Event received', {
        type: aepEvent.$type,
        detail: aepEvent.detail,
      });

      const { detail } = aepEvent;

      if (detail?.eventType !== 'search') {
        logger.log('Ignoring non-search event type', detail?.eventType);
        return null;
      }

      const metadata = detail?.metadata ?? {};
      const eventFilters = Array.isArray(metadata.filters) ? metadata.filters : [];
      const eventTerm = typeof metadata.term === 'string' ? metadata.term : '';

      logger.log('Extracted search event data', { term: eventTerm, filters: eventFilters });

      if (eventTerm.trim() === '' && eventFilters.length === 0) {
        logger.log('Ignoring empty search event (no term and no filters)');
        return null;
      }

      const payload: SearchPayload = {
        term: eventTerm,
        filters: eventFilters.length > 0 ? { caasFilters: eventFilters } : {},
        source: SEARCH_SOURCES.FILTER,
      };

      setPartnerState('searchPayload', payload);
      logger.log('Stored search payload', payload);

      const existingTimer = getPartnerState('searchEventTimer');
      if (existingTimer) {
        clearTimeout(existingTimer as ReturnType<typeof setTimeout>);
        logger.log('Cleared existing search event timer');
      }

      setPartnerState(
        'searchEventTimer',
        setTimeout(() => {
          fireSatelliteEvent(SEARCH_TRACKING_EVENT, logger, testMode);
        }, DEBOUNCE_DELAY)
      );
      logger.log(`Search event debounced (${DEBOUNCE_DELAY}ms)`);

      return null;
    }
  );
}
