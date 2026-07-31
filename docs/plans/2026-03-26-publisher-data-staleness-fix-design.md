# Publisher Data Staleness & Race Condition Fix — Design

**Date:** 2026-03-26
**Status:** Approved

---

## Problem Summary

Two distinct bugs affect `publisherData` accuracy in AEP XDM events on the Adobe Exchange portal (React SPA).

### Bug 1 — Stale publisherData on listing page link clicks

When a user clicks a listing card on the browse/listing page (`/apps/browse/ec?...`), the `customDataCollectionOnBeforeEventSend` callback calls `extractPublisherDataScript()` which does a **global** `document.querySelectorAll('a[href^="/publisher/"]')` scan. The listing page has many cards, each with a publisher link. The script picks the **first** publisher link in DOM order, which is unrelated to the card that was clicked.

**Example:** User clicks "Megan Shannon" listing (publisher: Darryl Solis / gold), but `publisherData` in the XDM shows "DXAutoOrg Stage Test" / platinum — because that card happens to appear first in the DOM.

### Bug 2 — publisherData: null on page reload (race condition)

When a detail page is hard-reloaded, an AEP data element calls `extractPublisherDataScript()` synchronously at DOM Ready / Library Loaded time — before React has rendered the publisher link (`a[href^="/publisher/"]`). The scan finds nothing and returns `null`.

Additionally, `spaPublisherNameMonitor` uses a `publisherMonitorHooked` flag that is never reset on SPA navigation. Once set, the monitor never re-installs for subsequent detail pages, leaving `window._adobePartners.publisherName` stale from the first detail page visited.

---

## DOM Context

**Listing page card** (`role="region"` root):

```html
<div role="region" class="spectrum-Card ...">
  <div class="sc-brPLxw cnKoTz">
    <a href="/apps/ec/601773/jade-cobb">Jade Cobb</a>
    <!-- listing title link -->
    <a href="/publisher/EC/.../dxautoorg-stage-test">
      <!-- publisher link (sibling) -->
      DXAutoOrg Stage Test
    </a>
  </div>
  <!-- partner badge img is in the card footer, NOT inside the publisher link -->
  <div data-testid="app-card-footer">
    <img src="...platinum-v2.svg" alt="Platinum Digital Experience Partner" />
  </div>
</div>
```

**Detail page** (publisher section):

```html
<a href="/publisher/ec/001DM00002O1iCTYAZ/dxautoorg-stage-test">
  <div data-testid="publisherName-display">DXAutoOrg Stage Test</div>
  <img src="...platinum-v2.svg" alt="Platinum Digital Experience Partner" />
</a>
```

Key observations:

- On the listing page, the publisher link is a **sibling** of the clicked listing title link — NOT in `composedPath`. However, both are descendants of the card's `role="region"` root, which IS an ancestor (in composedPath).
- On the detail page, `[data-testid="publisherName-display"]` lives **inside** the publisher link. The `spaPublisherNameMonitor` targets this element.

---

## Design

### Fix 1 — Scope publisher extraction to clicked card (`extractPublisherDataScript` + before-event-send)

**Root element scoping in `extractPublisherDataScript`:**

Add an optional `root?: Element` parameter. Replace:

```typescript
document.querySelectorAll<HTMLAnchorElement>('a[href^="/publisher/"]');
```

with:

```typescript
(root ?? document).querySelectorAll<HTMLAnchorElement>('a[href^="/publisher/"]');
```

Apply the same root scoping to `extractPublisherName` (Strategy 1 and 2 use `document.querySelector` — these should also be scoped to root when provided):

- `document.querySelector('[data-testid="publisherName-display"]')` → `(root ?? document).querySelector(...)`
- `document.querySelector('[data-launchid="Publisher"]')` → `(root ?? document).querySelector(...)`

**Card context extraction in `customDataCollectionOnBeforeEventSend`:**

Before calling `extractPublisherDataScript`, resolve the card root from the click event:

```typescript
const cardRoot = event
  ? ((event.target as Element)?.closest('[role="region"]') ?? undefined)
  : undefined;
const publisherData = extractPublisherDataScript(testMode, cardRoot);
```

- If clicked element has a `[role="region"]` ancestor (listing page card) → scoped scan finds the right publisher.
- If no such ancestor (detail page, other pages) → `cardRoot` is `undefined` → falls back to global `document` scan.

**Why this works:**

- On the listing page, `event.target.closest('[role="region"]')` returns the specific card that was clicked.
- Scoping `querySelectorAll` to that card finds only the publisher link belonging to that listing.
- The partner badge `<img>` is inside `data-testid="app-card-footer"` within the same `role="region"` card — Strategy 3 of `extractPartnerLevel` (which already walks up to `[role="region"]`) continues to work correctly.

---

### Fix 2 — Reset monitor per SPA navigation + cache full PublisherData

#### Part A: Reset `publisherMonitorHooked` on SPA navigation

In `spaPublisherNameMonitor.ts`, add a URL comparison before the existing `hookKey` guard. Store the current URL at install time in a new state key (`publisherMonitorUrl`). On subsequent calls, if the URL has changed, clear `hookKey`, `publisherName`, and `publisherMonitorUrl` before proceeding with normal install logic.

```typescript
// Before the existing hookKey check:
const storedUrl = getPartnerStateByKey('publisherMonitorUrl') as string | undefined;
if (storedUrl && storedUrl !== window.location.href) {
  // URL changed — reset stale monitor state
  setPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.hookKey, undefined);
  setPartnerStateByKey(PUBLISHER_MONITOR_CONFIG.stateKey, undefined); // publisherName
  setPartnerStateByKey('publisherMonitorUrl', undefined);
  setPartnerStateByKey('publisherData', undefined);
}
```

After successful install, store the current URL:

```typescript
setPartnerStateByKey('publisherMonitorUrl', window.location.href);
```

This ensures the monitor re-installs fresh for every new detail page URL.

#### Part B: Store full `PublisherData` when the monitor fires

In `spaPublisherNameTracker.ts`, after the debounce resolves and before firing `spaPublisherNameCommit`, call `extractPublisherDataScript()` (global scan — at this point the detail page DOM is rendered) and store the result in `window._adobePartners.publisherData`:

```typescript
// Inside the debounce setTimeout callback, before fireSatelliteEvent:
const publisherData = extractPublisherDataScript(false);
setPartnerStateByKey('publisherData', publisherData);
```

This stores the complete `{ publisherID, description, partnerLevel }` object in global state after React has rendered, resolving the race condition.

#### Part C: Type system update

Add to `Window._adobePartners` interface in `src/types/index.ts`:

```typescript
/** Full publisher data stored by spaPublisherNameTracker after monitor fires */
publisherData?: PublisherData | null;
/** URL at the time publisherMonitorHooked was set, used to detect SPA navigation */
publisherMonitorUrl?: string;
```

#### AEP Launch configuration change (outside this codebase)

The AEP data element that provides `publisherData` for page view events should be updated to read from `window._adobePartners.publisherData` (populated async by the tracker) instead of calling `extractPublisherDataScript()` synchronously. This eliminates the race condition on page reload.

---

## Files Changed

| File                                                             | Change                                                                                                  |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `src/scripts/data/extractPublisherData.ts`                       | Add `root?: Element` parameter; scope `querySelectorAll` and `querySelector` calls                      |
| `src/scripts/callbacks/customDataCollectionOnBeforeEventSend.ts` | Extract `cardRoot` from `event.target.closest('[role="region"]')`; pass to `extractPublisherDataScript` |
| `src/scripts/spa/spaPublisherNameMonitor.ts`                     | URL-aware reset of hook state before guard check; store `publisherMonitorUrl` after install             |
| `src/scripts/spa/spaPublisherNameTracker.ts`                     | Store full `PublisherData` to state after debounce resolves                                             |
| `src/types/index.ts`                                             | Add `publisherData` and `publisherMonitorUrl` keys to `Window._adobePartners`                           |

---

## Behaviour After Fix

| Scenario                                | Before                                  | After                                                                                      |
| --------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------ |
| Click listing card on browse page       | Picks first publisher in DOM (wrong)    | Scoped to clicked card (correct)                                                           |
| Click listing title on detail page      | Correct (only one publisher in DOM)     | Unchanged                                                                                  |
| Hard reload detail page                 | `publisherData: null` intermittently    | null on page view (unavoidable), but stored after monitor fires; subsequent events correct |
| Navigate SPA: detail → listing → detail | Monitor stuck on first page's publisher | Monitor resets per URL; correct publisher stored each time                                 |
