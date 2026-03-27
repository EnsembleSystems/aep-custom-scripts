# Publisher Data Staleness & Race Condition Fix — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix two bugs: (1) `publisherData` picks the wrong publisher when clicking listing cards on the browse page, and (2) `publisherData` is null on hard-reload of detail pages due to a race condition.

**Architecture:** Fix 1 adds an optional `root` element to `extractPublisherDataScript` so the DOM scan is scoped to the clicked card (`event.target.closest('[role="region"]')`). Fix 2 resets the `spaPublisherNameMonitor` per URL change so it re-installs on each SPA navigation, and uses the existing `onEmit` hook to store the full `PublisherData` object to `window._adobePartners.publisherData` after React renders — eliminating the synchronous-before-render race.

**Tech Stack:** TypeScript, esbuild (no test framework — verify with `npm run type-check` and `npm run build`)

**Design doc:** `docs/plans/2026-03-26-publisher-data-staleness-fix-design.md`

---

## Pre-flight

```bash
cd "/Users/colew/Documents/Root/Work/AEM/Adobe Unified  Portal/aep-custom-scripts"
npm run type-check   # must pass clean before starting
```

---

## Task 1 — Add `publisherData` and `publisherMonitorUrl` to Window type

**Files:** Modify `src/types/index.ts`

**Context:** `window._adobePartners` currently has `publisherName?: string`. We're adding a new key to store the resolved full `PublisherData` object, and a second key to track the URL at monitor install time (used for SPA navigation detection in Task 3).

**Steps:**

1. Open `src/types/index.ts`. Find the `Window._adobePartners` block (around line 149):

   ```typescript
   /** Publisher name detected by the observer */
   publisherName?: string;
   ```

2. Add two new entries directly after `publisherName`:

   ```typescript
   /** Publisher name detected by the observer */
   publisherName?: string;
   /** Full publisher data stored after spaPublisherNameMonitor fires */
   publisherData?: PublisherData | null;
   /** URL at time publisherMonitorHooked was set — used to detect SPA navigation */
   publisherMonitorUrl?: string;
   ```

3. Verify:

   ```bash
   npm run type-check
   ```

   Expected: no errors.

4. Commit:
   ```bash
   git add src/types/index.ts
   git commit -m "types: add publisherData and publisherMonitorUrl to Window._adobePartners"
   ```

---

## Task 2 — Add `root` parameter to `extractPublisherDataScript`

**Files:** Modify `src/scripts/data/extractPublisherData.ts`

**Context:** Currently all `querySelector`/`querySelectorAll` calls use `document` as root, which causes the wrong publisher to be picked on the multi-card listing page. Scoping to an element limits the search to that element's subtree.

**Steps:**

1. Update the signature of `extractPublisherName` (line 61) to accept `root`:

   ```typescript
   function extractPublisherName(links: NodeListOf<HTMLAnchorElement>, logger: Logger, root?: Element): string {
   ```

2. Inside `extractPublisherName`, update Strategy 1 (line 63):

   ```typescript
   // Strategy 1: data-testid
   const byTestId = (root ?? document).querySelector<HTMLElement>(
     '[data-testid="publisherName-display"]'
   );
   ```

3. Inside `extractPublisherName`, update Strategy 2 (line 69):

   ```typescript
   // Strategy 2: data-launchid
   const byLaunchId = (root ?? document).querySelector<HTMLElement>('[data-launchid="Publisher"]');
   ```

   Strategy 3 (scanning the already-scoped `links` NodeList) needs no change.

4. Update the signature of `extractPublisherDataScript` (line 152) to accept `root`:

   ```typescript
   export function extractPublisherDataScript(testMode: boolean = false, root?: Element): PublisherData | null {
   ```

5. Inside the script body, scope the links query (line 166):

   ```typescript
   const links = (root ?? document).querySelectorAll<HTMLAnchorElement>('a[href^="/publisher/"]');
   ```

6. Pass `root` through to `extractPublisherName` (line 185):

   ```typescript
   const description = extractPublisherName(links, logger, root);
   ```

   (`extractPartnerLevel` takes `links` which are already scoped — no change needed.)

7. Verify:

   ```bash
   npm run type-check
   ```

   Expected: no errors.

8. Commit:
   ```bash
   git add src/scripts/data/extractPublisherData.ts
   git commit -m "fix(extractPublisherData): add optional root element to scope DOM scan"
   ```

---

## Task 3 — Pass card root to `extractPublisherDataScript` in before-event-send

**Files:** Modify `src/scripts/callbacks/customDataCollectionOnBeforeEventSend.ts`

**Context:** The before-event-send already has `event` (the click event). On the listing page, `event.target.closest('[role="region"]')` returns the specific card that was clicked. We pass this as the root to scope publisher extraction to that card. On the detail page, no `[role="region"]` ancestor exists, so it falls back to `undefined` (global scan).

**Steps:**

1. Find the existing `extractPublisherDataScript` call (around line 547):

   ```typescript
   // Extract publisher data from localStorage
   const publisherData = extractPublisherDataScript(testMode);
   logger.log('Extracted publisher data from localStorage', publisherData);
   ```

2. Replace those two lines with:

   ```typescript
   // Extract publisher data — scope to clicked card if available (listing page),
   // fall back to global scan (detail page has only one publisher)
   const cardRoot = event
     ? ((event.target as Element)?.closest('[role="region"]') ?? undefined)
     : undefined;
   const publisherData = extractPublisherDataScript(testMode, cardRoot);
   logger.log('Extracted publisher data', publisherData);
   ```

3. Verify:

   ```bash
   npm run type-check
   ```

   Expected: no errors.

4. Commit:
   ```bash
   git add src/scripts/callbacks/customDataCollectionOnBeforeEventSend.ts
   git commit -m "fix(beforeEventSend): scope publisher extraction to clicked card via role=region"
   ```

---

## Task 4 — Reset monitor per SPA navigation + store full `PublisherData` on emit

**Files:** Modify `src/scripts/spa/spaPublisherNameMonitor.ts`

**Context:** Two sub-problems solved here:

_Sub-problem A (stale monitor):_ `publisherMonitorHooked` is set to `true` after first install and never cleared. On subsequent SPA navigations, the monitor returns `alreadyHooked: true` and never re-installs, leaving `publisherName` stale from the first detail page visited. Fix: before the `hookKey` guard, compare the stored URL against `window.location.href`. If different, clear hook state and proceed to reinstall.

_Sub-problem B (race condition):_ The AEP data element for page views calls `extractPublisherDataScript()` synchronously before React renders. Fix: use `spaPublisherNameMonitor`'s existing `onEmit` config hook to run `extractPublisherDataScript()` and store the full result in `window._adobePartners.publisherData` immediately after the publisher element renders. The AEP data element can then read from `window._adobePartners.publisherData` (stored async) instead of running a live scan.

**Steps:**

1. Add an import for `extractPublisherDataScript` at the top of the file (after existing imports):

   ```typescript
   import { extractPublisherDataScript } from '../data/extractPublisherData.js';
   ```

2. Update `PUBLISHER_MONITOR_CONFIG` to add an `onEmit` callback. The current config ends at:

   ```typescript
   disconnectAfterFirst: true,
   };
   ```

   Change it to:

   ```typescript
   disconnectAfterFirst: true,
   onEmit: () => {
     const publisherData = extractPublisherDataScript(false);
     setPartnerStateByKey('publisherData', publisherData);
   },
   };
   ```

3. Inside the main `spaPublisherNameMonitorScript` function, locate the existing `hookKey` guard (around line 92):

   ```typescript
   if (getPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.hookKey)) {
     logger.log('Publisher name observer already installed');
     return {
       success: true,
       message: 'Publisher name observer already installed',
       alreadyHooked: true,
     };
   }
   ```

4. Insert a URL-change reset **before** that guard:

   ```typescript
   // Reset stale monitor state when the SPA has navigated to a new URL
   const storedUrl = getPartnerStateByKey('publisherMonitorUrl') as string | undefined;
   if (storedUrl !== undefined && storedUrl !== window.location.href) {
     logger.log('URL changed — resetting publisher monitor state', {
       from: storedUrl,
       to: window.location.href,
     });
     setPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.hookKey, undefined);
     setPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.stateKey, undefined);
     setPartnerStateByKey('publisherMonitorUrl', undefined);
     setPartnerStateByKey('publisherData', undefined);
   }
   ```

5. After the existing `setPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.hookKey, true)` line (around line 104), add:

   ```typescript
   setPartnerStateByKey('publisherMonitorUrl', window.location.href);
   ```

   The full block after the `installElementObserver` call should look like:

   ```typescript
   if (result.success) {
     setPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.hookKey, true);
     setPartnerStateByKey('publisherMonitorUrl', window.location.href);
   }
   ```

6. Verify:

   ```bash
   npm run type-check
   ```

   Expected: no errors.

7. Commit:
   ```bash
   git add src/scripts/spa/spaPublisherNameMonitor.ts
   git commit -m "fix(spaPublisherNameMonitor): reset per URL change, store full PublisherData on emit"
   ```

---

## Task 5 — Build all changed scripts

**Steps:**

1. Build:

   ```bash
   npm run build
   ```

   Expected: `build/extractPublisherData.js`, `build/customDataCollectionOnBeforeEventSend.js`, `build/spaPublisherNameMonitor.js` regenerated. No errors.

2. Lint:

   ```bash
   npm run lint
   ```

   Expected: no errors or warnings in changed files.

3. Commit built files:
   ```bash
   git add build/extractPublisherData.js \
           build/customDataCollectionOnBeforeEventSend.js \
           build/spaPublisherNameMonitor.js
   git commit -m "build: rebuild publisher data fix scripts"
   ```

---

## Task 6 — Manual verification checklist

After deploying to AEP stage:

**Bug 1 (scoped extraction):**

- [ ] Go to listing page (`/apps/browse/ec?...`)
- [ ] Click a listing card — confirm XDM `publisherData` matches the publisher shown on that specific card
- [ ] Click a different listing card — confirm `publisherData` updates to the new card's publisher

**Bug 2 (race condition):**

- [ ] Hard-reload a detail page — confirm `window._adobePartners.publisherData` is populated after React renders (check via `localStorage.setItem('__aep_scripts_debug', 'true')` and monitor console logs)
- [ ] Confirm subsequent link click events on the detail page have correct `publisherData`
- [ ] Navigate SPA: detail page A → listing page → detail page B — confirm `publisherData` updates to B's publisher (not stale from A)

**AEP Launch change (outside this codebase — required to fix page view null):**

- [ ] Update the AEP data element that provides `publisherData` for page view events to read from `window._adobePartners?.publisherData` instead of calling `extractPublisherDataScript()` synchronously

---

## File Change Summary

| File                                                             | Type    | Change                                                                                                                |
| ---------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------- |
| `src/types/index.ts`                                             | Modify  | Add `publisherData` and `publisherMonitorUrl` to `Window._adobePartners`                                              |
| `src/scripts/data/extractPublisherData.ts`                       | Modify  | Add `root?: Element` to function signatures; scope queries                                                            |
| `src/scripts/callbacks/customDataCollectionOnBeforeEventSend.ts` | Modify  | Resolve card root from click event; pass to extractor                                                                 |
| `src/scripts/spa/spaPublisherNameMonitor.ts`                     | Modify  | URL-aware reset before hookKey guard; `onEmit` stores full `PublisherData`; store `publisherMonitorUrl` after install |
| `build/extractPublisherData.js`                                  | Rebuild | —                                                                                                                     |
| `build/customDataCollectionOnBeforeEventSend.js`                 | Rebuild | —                                                                                                                     |
| `build/spaPublisherNameMonitor.js`                               | Rebuild | —                                                                                                                     |
