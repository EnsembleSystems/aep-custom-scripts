/**
 * Common types for AEP Custom Scripts
 */

export interface BaseConfig {
  timeout?: number;
}

export interface LoggerConfig {
  prefix: string;
  isTestMode: boolean;
}

export type FetchResult<T> = T | null;

/**
 * Partner Card Context type
 * Used by partner card tracking scripts
 */
export interface PartnerCardCtx {
  cardTitle: string;
  contentID: string;
  contentType: string;
  ctaText: string;
  filterContext: string;
  name: string;
  position: string;
  sectionID: string;
}

/**
 * Cart item data extracted from Magento's mage-cache-storage
 * Matches XDM schema: _adobepartners.Checkout.itemsInCart[]
 */
export interface CartItem {
  type: string;
  quantity: number;
  productID: string;
  productName: string;
  SKU: string;
  url: string;
  price: number;
}

/**
 * Checkout data extracted when Place Order is clicked
 * Matches XDM schema: _adobepartners.Checkout
 */
export interface CheckoutData {
  paymentType: string;
  itemsInCart: CartItem[];
}

/**
 * IMS organization data extracted from localStorage
 * Used by extractImsData and customDataCollectionOnBeforeEventSend
 */
export interface ImsData {
  imsID: string;
  imsName: string;
}

/**
 * Publisher data extracted from DOM links
 * Used by extractPublisherData and customDataCollectionOnBeforeEventSend
 */
export interface PublisherData {
  publisherID: string;
  description: string;
  partnerLevel: string;
}

/**
 * Listing metadata extracted from listing detail pages
 * Used by extractListingData
 */
export interface ListingData {
  requiredProducts: string[];
  optionalProducts: string[];
  appType: string;
  publishedDate: string | undefined;
  version: string;
  language: string;
}

/**
 * App listing from the appregistry API response.
 * Used by listingDataApiInterceptor to cache listing data per app ID.
 */
export interface AppRegistryListing {
  id: string;
  appType?: string;
  hostApps?: string[];
  optionalProducts?: string[];
  publishedDate?: string;
  version?: string;
}

/**
 * Content object passed to Launch's before event send / click filter callbacks.
 * Used by events utils, customDataCollectionOnFilterClickCallback, and
 * customDataCollectionOnBeforeEventSend.
 */
export interface LaunchEventContent {
  clickedElement?: Element;
  xdm?: {
    eventType?: string;
    _adobepartners?: {
      partnerData?: unknown;
      cardCollection?: unknown;
      linkClickLabel?: string;
      Checkout?: CheckoutData;
      eventData?: unknown;
      attendeeData?: unknown;
      listingData?: unknown;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

// Extend Window interface to include Adobe Partners namespace
declare global {
  interface Window {
    /** AEP Web SDK alloy function */
    alloy?: (command: string, options?: Record<string, unknown>) => Promise<unknown>;

    _adobePartners?: {
      // Event data (from fetchEventData/getEventData)
      eventData?: {
        apiResponse?: unknown;
      };

      // Title change monitoring
      /** Flag to prevent duplicate observer installation */
      titleMonitorHooked?: boolean;
      /** MutationObserver instance for cleanup */
      titleMonitorObserver?: MutationObserver;
      /** Timeout ID for the 10s title monitor auto-disconnect */
      titleMonitorTimeout?: ReturnType<typeof setTimeout>;
      /** Title value detected by the observer */
      titleValue?: string;

      // Page view tracking
      /** Debounce timer for page view tracking */
      pageViewTimer?: ReturnType<typeof setTimeout>;
      /** Last tracked page view key for deduplication */
      lastPageViewKey?: string;
      /** Previous page URL for SPA referrer tracking */
      previousPageUrl?: string;

      // Search tracking
      /** Current search payload */
      searchPayload?: import('../utils/searchUrlParser.js').SearchPayload;
      /** Debounce timer for dynamic search tracking */
      searchUrlTimer?: ReturnType<typeof setTimeout>;
      /** Debounce timer for custom event search tracking */
      searchEventTimer?: ReturnType<typeof setTimeout>;
      /** Last tracked search key for deduplication */
      lastSearchKey?: string;
      /** Flag to prevent duplicate URL hook installation */
      urlHooked?: boolean;
      /** Flag to ensure entry search check runs only once per page load */
      entrySearchChecked?: boolean;

      // Publisher name monitoring
      /** Flag to prevent duplicate publisher observer installation */
      publisherMonitorHooked?: boolean;
      /** MutationObserver instance watching for the publisher name element */
      publisherMonitorObserver?: MutationObserver;
      /** Timeout ID for the 10s publisher monitor auto-disconnect */
      publisherMonitorTimeout?: ReturnType<typeof setTimeout>;
      /** Publisher name detected by the observer */
      publisherName?: string;
      /** Full publisher data stored after spaPublisherNameMonitor fires */
      publisherData?: PublisherData | null;
      /** URL at time publisherMonitorHooked was set — used to detect SPA navigation */
      publisherMonitorUrl?: string;

      // Listing data cache (populated by listingDataApiInterceptor)
      /** Map of app ID → ListingData from intercepted appregistry API responses */
      listingDataCache?: Record<string, ListingData>;
      /** Flag to prevent duplicate fetch interceptor installation */
      listingDataInterceptorHooked?: boolean;
      /** Base URL of the appregistry API (e.g. https://appregistry-stage.adobe.io) */
      listingDataApiBaseUrl?: string;
      /** Request init (headers etc.) captured from the first intercepted appregistry request */
      listingDataApiRequestInit?: RequestInit;
      /** Flag to prevent duplicate hover prefetcher installation */
      listingDataHoverPrefetcherHooked?: boolean;

      /** Debounce timer for publisher name tracking */
      publisherNameTimer?: ReturnType<typeof setTimeout>;
      /** Last tracked publisher name key for deduplication */
      lastPublisherNameKey?: string;

      // Media session tracking
      /** Active alloy media session state */
      mediaSession?: {
        /** Alloy session ID returned by createMediaSession; null between sessions */
        sessionID: string | null;
        /** Active ping interval; null when not playing */
        pingInterval: ReturnType<typeof setInterval> | null;
        /** Whether the video is currently playing */
        isPlaying: boolean;
        /** True after the MutationObserver is installed — prevents duplicates */
        observerHooked: boolean;
        /** In-flight createMediaSession promise; set before the alloy call resolves so
         *  pause/ended handlers can await it even when play and pause fire in rapid succession */
        pendingSession: Promise<string | null> | null;
      };
    };

    /** AEP Launch satellite object */
    _satellite?: {
      setVar: (name: string, value: unknown) => void;
      getVar: (name: string) => Record<string, unknown> | undefined;
      track: (eventName: string) => void;
    };
  }
}
