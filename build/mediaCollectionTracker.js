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

// src/utils/globalState.ts
function ensurePartnerNamespace() {
  if (!window._adobePartners) {
    window._adobePartners = {};
  }
  return window._adobePartners;
}
function getPartnerState(key) {
  var _a;
  return (_a = window._adobePartners) == null ? void 0 : _a[key];
}
function setPartnerState(key, value) {
  const ns = ensurePartnerNamespace();
  ns[key] = value;
}

// src/scripts/mediaCollectionTracker.ts
var SCRIPT_NAME = "Media Collection Tracker";
var PING_INTERVAL_MS = 1e4;
var OBSERVER_TIMEOUT_MS = 3e4;
var VIDEO_SELECTOR = "video[data-video-source]";
var CONTAINER_SELECTOR = ".asset-preview-block-container";
var DAA_LH_ATTR = "daa-lh";
var DAA_LH_SEPARATOR = " | ";
var PLAYER_NAME = "Asset Preview Player";
var CONTENT_TYPE = "VOD";
var STREAM_TYPE = "video";
function isAlloyAvailable() {
  return typeof window.alloy === "function";
}
function getPlayhead(video) {
  return Math.floor(video.currentTime);
}
async function createMediaSession(video, sessionDetails, logger) {
  var _a, _b;
  if (!isAlloyAvailable()) {
    logger.warn("window.alloy not available, cannot create media session");
    return null;
  }
  try {
    const response = await window.alloy("createMediaSession", {
      xdm: {
        eventType: "media.sessionStart",
        mediaCollection: {
          playhead: getPlayhead(video),
          sessionDetails
        }
      }
    });
    logger.log("createMediaSession raw response", response);
    const sessionID = (_b = (_a = response.sessionID) != null ? _a : response.sessionId) != null ? _b : null;
    if (!sessionID) {
      logger.warn("createMediaSession returned no sessionID", response);
      return null;
    }
    logger.log("Media session created", { sessionID });
    return sessionID;
  } catch (error) {
    logger.error("Failed to create media session", error);
    return null;
  }
}
async function sendMediaEvent(eventType, sessionID, playhead, logger) {
  if (!isAlloyAvailable()) {
    logger.warn("window.alloy not available, cannot send media event");
    return;
  }
  try {
    await window.alloy("sendMediaEvent", {
      xdm: {
        eventType,
        mediaCollection: { playhead, sessionID }
      }
    });
    logger.log(`Sent ${eventType}`, { playhead, sessionID });
  } catch (error) {
    logger.error(`Failed to send ${eventType}`, error);
  }
}
function extractVideoTitle(video) {
  var _a, _b, _c;
  const container = video.closest(CONTAINER_SELECTOR);
  if (!container) return "";
  const daaLh = (_a = container.getAttribute(DAA_LH_ATTR)) != null ? _a : "";
  return (_c = (_b = daaLh.split(DAA_LH_SEPARATOR)[1]) == null ? void 0 : _b.trim()) != null ? _c : "";
}
function extractSessionDetails(video) {
  const title = extractVideoTitle(video) || "Unknown Video";
  const length = Number.isFinite(video.duration) ? Math.floor(video.duration) : 0;
  return {
    name: title,
    friendlyName: title,
    length,
    contentType: CONTENT_TYPE,
    streamType: STREAM_TYPE,
    playerName: PLAYER_NAME,
    channel: window.location.hostname
  };
}
function startPing(video, logger) {
  return setInterval(() => {
    const session = getPartnerState("mediaSession");
    if (!(session == null ? void 0 : session.sessionID)) return;
    sendMediaEvent("media.ping", session.sessionID, getPlayhead(video), logger);
  }, PING_INTERVAL_MS);
}
function stopPing() {
  const session = getPartnerState("mediaSession");
  if (session == null ? void 0 : session.pingInterval) {
    clearInterval(session.pingInterval);
    setPartnerState("mediaSession", __spreadProps(__spreadValues({}, session), { pingInterval: null }));
  }
}
async function handlePlay(video, logger) {
  var _a, _b;
  const session = getPartnerState("mediaSession");
  if (!session) {
    logger.warn("handlePlay called before session state was initialized \u2014 skipping");
    return;
  }
  let sessionID = (_a = session.sessionID) != null ? _a : null;
  if (!sessionID) {
    const details = extractSessionDetails(video);
    logger.log("Starting new media session", details);
    const pending = createMediaSession(video, details, logger);
    setPartnerState("mediaSession", __spreadProps(__spreadValues({}, session), { pendingSession: pending }));
    sessionID = await pending;
    logger.log("createMediaSession resolved", { sessionID });
    const afterCreate = (_b = getPartnerState("mediaSession")) != null ? _b : session;
    if (!sessionID) {
      setPartnerState("mediaSession", __spreadProps(__spreadValues({}, afterCreate), { pendingSession: null }));
      return;
    }
    setPartnerState("mediaSession", __spreadProps(__spreadValues({}, afterCreate), {
      sessionID,
      pendingSession: null,
      isPlaying: true
    }));
  } else {
    setPartnerState("mediaSession", __spreadProps(__spreadValues({}, session), { isPlaying: true }));
  }
  stopPing();
  await sendMediaEvent("media.play", sessionID, getPlayhead(video), logger);
  const pingInterval = startPing(video, logger);
  const updated = getPartnerState("mediaSession");
  setPartnerState("mediaSession", __spreadProps(__spreadValues({}, updated != null ? updated : session), { pingInterval, isPlaying: true }));
}
async function handleEnded(video, logger) {
  var _a;
  stopPing();
  const session = getPartnerState("mediaSession");
  const { sessionID } = session != null ? session : {};
  setPartnerState("mediaSession", {
    sessionID: null,
    pingInterval: null,
    isPlaying: false,
    observerHooked: (_a = session == null ? void 0 : session.observerHooked) != null ? _a : false,
    pendingSession: null
  });
  if (!sessionID) {
    logger.log("No active session to complete");
    return;
  }
  await sendMediaEvent("media.sessionComplete", sessionID, getPlayhead(video), logger);
  const details = extractSessionDetails(video);
  logger.testResult({
    eventType: "media.sessionComplete",
    mediaCollection: {
      sessionID,
      playhead: getPlayhead(video),
      sessionDetails: details
    }
  });
  logger.log("Media session complete \u2014 state reset for potential replay");
}
async function handlePause(video, logger) {
  var _a, _b;
  if (video.ended) {
    logger.log("Pause fired at video end \u2014 delegating to session complete");
    await handleEnded(video, logger);
    return;
  }
  const pending = (_b = (_a = getPartnerState("mediaSession")) == null ? void 0 : _a.pendingSession) != null ? _b : null;
  if (pending) {
    logger.log("Session creation in progress \u2014 awaiting before pause");
    await pending;
  }
  stopPing();
  const session = getPartnerState("mediaSession");
  if (!(session == null ? void 0 : session.sessionID)) {
    logger.log("No active session to pause");
    return;
  }
  setPartnerState("mediaSession", __spreadProps(__spreadValues({}, session), { isPlaying: false }));
  sendMediaEvent("media.pauseStart", session.sessionID, getPlayhead(video), logger);
}
function attachVideoListeners(video, logger) {
  logger.log("Attaching listeners to video", { src: video.getAttribute("data-video-source") });
  if (video.loop) {
    let lastTime = 0;
    let isHandlingLoop = false;
    video.addEventListener("timeupdate", async () => {
      const current = video.currentTime;
      const loopDetected = !isHandlingLoop && video.duration - lastTime < 2 && current < 2 && current < lastTime;
      lastTime = current;
      if (!loopDetected) return;
      isHandlingLoop = true;
      logger.log("Loop detected via timeupdate \u2014 completing session and starting new one");
      await handleEnded(video, logger);
      await handlePlay(video, logger);
      isHandlingLoop = false;
    });
  }
  video.addEventListener("play", () => {
    handlePlay(video, logger);
  });
  video.addEventListener("pause", () => {
    handlePause(video, logger);
  });
  video.addEventListener("ended", () => {
    handleEnded(video, logger);
  });
  logger.log("Video event listeners attached");
}
function observeForVideo(logger) {
  const existing = getPartnerState("mediaSession");
  if (existing == null ? void 0 : existing.observerHooked) {
    logger.log("Observer already installed, skipping");
    return;
  }
  setPartnerState("mediaSession", {
    sessionID: null,
    pingInterval: null,
    isPlaying: false,
    observerHooked: true,
    pendingSession: null
  });
  const immediateVideo = document.querySelector(VIDEO_SELECTOR);
  if (immediateVideo) {
    logger.log("Video element found immediately");
    attachVideoListeners(immediateVideo, logger);
    return;
  }
  logger.log(
    `Video not yet in DOM \u2014 installing MutationObserver (timeout: ${OBSERVER_TIMEOUT_MS}ms)`
  );
  let timeoutId;
  const observer = new MutationObserver((_mutations, obs) => {
    const video = document.querySelector(VIDEO_SELECTOR);
    if (!video) return;
    logger.log("Video element detected by MutationObserver");
    obs.disconnect();
    clearTimeout(timeoutId);
    attachVideoListeners(video, logger);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  timeoutId = setTimeout(() => {
    observer.disconnect();
    logger.warn(`MutationObserver timed out after ${OBSERVER_TIMEOUT_MS}ms \u2014 no video found`);
  }, OBSERVER_TIMEOUT_MS);
}
function mediaCollectionTrackerScript(testMode = false) {
  return executeScript(
    {
      scriptName: SCRIPT_NAME,
      testMode,
      testHeaderTitle: "MEDIA COLLECTION TRACKER \u2014 TEST MODE",
      onError: (error, logger) => {
        logger.error("Unexpected error:", error);
        return null;
      }
    },
    (logger) => {
      logger.log("Initializing media collection tracker");
      observeForVideo(logger);
      return null;
    }
  );
}


return mediaCollectionTrackerScript(TEST_MODE);