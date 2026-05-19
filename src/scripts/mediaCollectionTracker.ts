/**
 * Media Collection Tracker
 *
 * Tracks video engagement events on the Asset Preview Player using the
 * AEP Web SDK Streaming Media plugin (must be configured in Launch already).
 *
 * Events tracked: sessionStart, play, pauseStart, ping (10s), sessionComplete.
 * Metadata extracted from DOM: title from daa-lh attribute, duration from video.duration.
 *
 * USAGE IN ADOBE LAUNCH:
 * ----------------------
 * Rule: "Track Media Events — Asset Preview Video"
 * Trigger: Library Loaded (Top of Page)
 * Condition: URL matches pages with the asset preview video player
 * Action: Custom Code — paste the built output of this script.
 */

import { executeScript } from '../utils/script.js';
import { getPartnerState, setPartnerState } from '../utils/globalState.js';
import type { Logger } from '../utils/logger.js';

// ============================================================================
// CONSTANTS
// ============================================================================

const SCRIPT_NAME = 'Media Collection Tracker';
const PING_INTERVAL_MS = 10_000;
const OBSERVER_TIMEOUT_MS = 30_000;
const VIDEO_SELECTOR = 'video[data-video-source]';
const CONTAINER_SELECTOR = '.asset-preview-block-container';
const DAA_LH_ATTR = 'daa-lh';
const DAA_LH_SEPARATOR = ' | ';
const PLAYER_NAME = 'Asset Preview Player';
const CONTENT_TYPE = 'VOD' as const;
const STREAM_TYPE = 'video' as const;

// ============================================================================
// TYPES
// ============================================================================

interface MediaSessionDetails {
  name: string;
  friendlyName: string;
  length: number;
  contentType: typeof CONTENT_TYPE;
  streamType: typeof STREAM_TYPE;
  playerName: string;
  channel: string;
}

// ============================================================================
// ALLOY HELPERS
// ============================================================================

function isAlloyAvailable(): boolean {
  return typeof window.alloy === 'function';
}

function getPlayhead(video: HTMLVideoElement): number {
  return Math.floor(video.currentTime);
}

async function createMediaSession(
  video: HTMLVideoElement,
  sessionDetails: MediaSessionDetails,
  logger: Logger
): Promise<string | null> {
  if (!isAlloyAvailable()) {
    logger.warn('window.alloy not available, cannot create media session');
    return null;
  }

  try {
    const response = (await window.alloy!('createMediaSession', {
      xdm: {
        eventType: 'media.sessionStart',
        mediaCollection: {
          playhead: getPlayhead(video),
          sessionDetails,
        },
      },
    })) as { sessionID?: string; sessionId?: string };

    logger.log('createMediaSession raw response', response);
    // The SDK spec uses sessionID (uppercase) but some versions return sessionId (lowercase).
    const sessionID = response.sessionID ?? response.sessionId ?? null;
    if (!sessionID) {
      logger.warn('createMediaSession returned no sessionID', response);
      return null;
    }

    logger.log('Media session created', { sessionID });
    return sessionID;
  } catch (error) {
    logger.error('Failed to create media session', error);
    return null;
  }
}

async function sendMediaEvent(
  eventType: string,
  sessionID: string,
  playhead: number,
  logger: Logger
): Promise<void> {
  if (!isAlloyAvailable()) {
    logger.warn('window.alloy not available, cannot send media event');
    return;
  }

  try {
    await window.alloy!('sendMediaEvent', {
      xdm: {
        eventType,
        mediaCollection: { playhead, sessionID },
      },
    });
    logger.log(`Sent ${eventType}`, { playhead, sessionID });
  } catch (error) {
    logger.error(`Failed to send ${eventType}`, error);
  }
}

// ============================================================================
// METADATA EXTRACTION
// ============================================================================

function extractVideoTitle(video: HTMLVideoElement): string {
  const container = video.closest(CONTAINER_SELECTOR);
  if (!container) return '';
  const daaLh = container.getAttribute(DAA_LH_ATTR) ?? '';
  return daaLh.split(DAA_LH_SEPARATOR)[1]?.trim() ?? '';
}

function extractSessionDetails(video: HTMLVideoElement): MediaSessionDetails {
  const title = extractVideoTitle(video) || 'Unknown Video';
  const length = Number.isFinite(video.duration) ? Math.floor(video.duration) : 0;

  return {
    name: title,
    friendlyName: title,
    length,
    contentType: CONTENT_TYPE,
    streamType: STREAM_TYPE,
    playerName: PLAYER_NAME,
    channel: window.location.hostname,
  };
}

// ============================================================================
// PING MANAGEMENT
// ============================================================================

function startPing(video: HTMLVideoElement, logger: Logger): ReturnType<typeof setInterval> {
  return setInterval(() => {
    const session = getPartnerState('mediaSession');
    if (!session?.sessionID) return;
    sendMediaEvent('media.ping', session.sessionID, getPlayhead(video), logger);
  }, PING_INTERVAL_MS);
}

function stopPing(): void {
  const session = getPartnerState('mediaSession');
  if (session?.pingInterval) {
    clearInterval(session.pingInterval);
    setPartnerState('mediaSession', { ...session, pingInterval: null });
  }
}

// ============================================================================
// EVENT HANDLERS
// ============================================================================

async function handlePlay(video: HTMLVideoElement, logger: Logger): Promise<void> {
  const session = getPartnerState('mediaSession');

  if (!session) {
    logger.warn('handlePlay called before session state was initialized — skipping');
    return;
  }

  let sessionID = session.sessionID ?? null;

  if (!sessionID) {
    const details = extractSessionDetails(video);
    logger.log('Starting new media session', details);
    const pending = createMediaSession(video, details, logger);
    // Store the pending promise in shared state BEFORE awaiting — handlePause reads
    // it from here, so it finds it even if alloy resolves before the pause macrotask.
    setPartnerState('mediaSession', { ...session, pendingSession: pending });
    sessionID = await pending;
    logger.log('createMediaSession resolved', { sessionID });
    const afterCreate = getPartnerState('mediaSession') ?? session;
    if (!sessionID) {
      setPartnerState('mediaSession', { ...afterCreate, pendingSession: null });
      return;
    }
    setPartnerState('mediaSession', {
      ...afterCreate,
      sessionID,
      pendingSession: null,
      isPlaying: true,
    });
  } else {
    setPartnerState('mediaSession', { ...session, isPlaying: true });
  }

  // Clear any stale interval before starting a new one
  stopPing();

  await sendMediaEvent('media.play', sessionID, getPlayhead(video), logger);

  const pingInterval = startPing(video, logger);
  const updated = getPartnerState('mediaSession');
  setPartnerState('mediaSession', { ...(updated ?? session), pingInterval, isPlaying: true });
}

async function handleEnded(video: HTMLVideoElement, logger: Logger): Promise<void> {
  stopPing();

  const session = getPartnerState('mediaSession');
  const { sessionID } = session ?? {};

  // Clear state synchronously before the async alloy call — makes this function
  // idempotent so a second invocation (e.g. from handlePause + ended event) exits early.
  setPartnerState('mediaSession', {
    sessionID: null,
    pingInterval: null,
    isPlaying: false,
    observerHooked: session?.observerHooked ?? false,
    pendingSession: null,
  });

  if (!sessionID) {
    logger.log('No active session to complete');
    return;
  }

  await sendMediaEvent('media.sessionComplete', sessionID, getPlayhead(video), logger);

  const details = extractSessionDetails(video);
  logger.testResult({
    eventType: 'media.sessionComplete',
    mediaCollection: {
      sessionID,
      playhead: getPlayhead(video),
      sessionDetails: details,
    },
  });
  logger.log('Media session complete — state reset for potential replay');
}

async function handlePause(video: HTMLVideoElement, logger: Logger): Promise<void> {
  // `pause` fires before `ended` in all browsers, and on some Lit-wrapped players
  // the `ended` event never fires at all. Delegate to handleEnded so sessionComplete
  // is sent either way. handleEnded is idempotent — a second call from the `ended`
  // event is a no-op because sessionID is cleared synchronously on the first call.
  if (video.ended) {
    logger.log('Pause fired at video end — delegating to session complete');
    await handleEnded(video, logger);
    return;
  }

  // If play fired and createMediaSession is still in-flight, wait for it so
  // sessionID is available before we check state.
  const pending = getPartnerState('mediaSession')?.pendingSession ?? null;
  if (pending) {
    logger.log('Session creation in progress — awaiting before pause');
    await pending;
  }

  // Stop ping after awaiting so we don't miss an interval started by handlePlay.
  stopPing();

  const session = getPartnerState('mediaSession');
  if (!session?.sessionID) {
    logger.log('No active session to pause');
    return;
  }

  setPartnerState('mediaSession', { ...session, isPlaying: false });
  sendMediaEvent('media.pauseStart', session.sessionID, getPlayhead(video), logger);
}

// ============================================================================
// VIDEO ELEMENT SETUP
// ============================================================================

function attachVideoListeners(video: HTMLVideoElement, logger: Logger): void {
  logger.log('Attaching listeners to video', { src: video.getAttribute('data-video-source') });

  // `ended` never fires on a looping video. Detect the wrap-around via timeupdate instead:
  // when currentTime jumps from near duration back to near 0, a loop occurred.
  if (video.loop) {
    let lastTime = 0;
    let isHandlingLoop = false;
    video.addEventListener('timeupdate', async () => {
      const current = video.currentTime;
      const loopDetected =
        !isHandlingLoop && video.duration - lastTime < 2 && current < 2 && current < lastTime;
      lastTime = current;
      if (!loopDetected) return;
      isHandlingLoop = true;
      logger.log('Loop detected via timeupdate — completing session and starting new one');
      await handleEnded(video, logger);
      await handlePlay(video, logger);
      isHandlingLoop = false;
    });
  }

  video.addEventListener('play', () => {
    handlePlay(video, logger);
  });
  video.addEventListener('pause', () => {
    handlePause(video, logger);
  });
  video.addEventListener('ended', () => {
    handleEnded(video, logger);
  });

  logger.log('Video event listeners attached');
}

// ============================================================================
// OBSERVER
// ============================================================================

function observeForVideo(logger: Logger): void {
  const existing = getPartnerState('mediaSession');
  if (existing?.observerHooked) {
    logger.log('Observer already installed, skipping');
    return;
  }

  setPartnerState('mediaSession', {
    sessionID: null,
    pingInterval: null,
    isPlaying: false,
    observerHooked: true,
    pendingSession: null,
  });

  // Check if the video element is already in the DOM
  const immediateVideo = document.querySelector<HTMLVideoElement>(VIDEO_SELECTOR);
  if (immediateVideo) {
    logger.log('Video element found immediately');
    attachVideoListeners(immediateVideo, logger);
    return;
  }

  logger.log(
    `Video not yet in DOM — installing MutationObserver (timeout: ${OBSERVER_TIMEOUT_MS}ms)`
  );

  let timeoutId: ReturnType<typeof setTimeout>;

  const observer = new MutationObserver((_mutations, obs) => {
    const video = document.querySelector<HTMLVideoElement>(VIDEO_SELECTOR);
    if (!video) return;
    logger.log('Video element detected by MutationObserver');
    obs.disconnect();
    clearTimeout(timeoutId);
    attachVideoListeners(video, logger);
  });

  observer.observe(document.body, { childList: true, subtree: true });

  timeoutId = setTimeout(() => {
    observer.disconnect();
    logger.warn(`MutationObserver timed out after ${OBSERVER_TIMEOUT_MS}ms — no video found`);
  }, OBSERVER_TIMEOUT_MS);
}

// ============================================================================
// MAIN
// ============================================================================

/**
 * @param testMode - Enables verbose console logging. Automatically toggled via
 *   localStorage key `__aep_scripts_debug` in the built output.
 */
export default function mediaCollectionTrackerScript(testMode: boolean = false): null {
  return executeScript(
    {
      scriptName: SCRIPT_NAME,
      testMode,
      testHeaderTitle: 'MEDIA COLLECTION TRACKER — TEST MODE',
      onError: (error, logger) => {
        logger.error('Unexpected error:', error);
        return null;
      },
    },
    (logger) => {
      logger.log('Initializing media collection tracker');
      observeForVideo(logger);
      return null;
    }
  );
}
