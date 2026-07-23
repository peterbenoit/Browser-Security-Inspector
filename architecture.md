# Architecture

## Purpose and boundary

PageSentry observes browser-visible evidence after an explicit user gesture. The extension must remain passive: it does not submit forms, click controls, navigate, replay requests, inject test payloads, or claim that a page is secure.

The MVP is local-only. There is no account, backend, telemetry, remote rule delivery, or advisory lookup.

## System shape

```text
Side panel UI
  │ user clicks Scan
  ▼
Manifest V3 service worker
  │ validates the requested tab and coordinates one bounded scan
  ▼
Isolated-world collector
  │ emits a narrow, redacted PageObservation
  ▼
Local rule engine
  │ returns evidence-backed Finding objects
  ▼
Side panel renders findings with textContent only
```

## Components

### Side panel

`src/popup.ts` owns user interaction and presentation inside Chrome's persistent side panel. The historical filename is retained to avoid an unnecessary entry-point rename. It asks Chrome for the active tab, rejects known protected URL schemes, requests a scan from the service worker, and renders returned findings. Captured strings are inserted with `textContent`; page data is never rendered as HTML.

### Service worker

`src/service-worker.ts` is the scan coordinator and the only current privileged execution boundary. The toolbar click records the exact tab that received Chrome's temporary `activeTab` grant, starts the scan within that action handler, and opens a tab-specific side panel. The worker injects the collector into that recorded top-level frame using `chrome.scripting`, analyzes the resulting observation locally, and publishes the bounded result through `chrome.storage.session`. Starting within the action handler prevents the temporary host grant from being separated from the scan by side-panel lifecycle or tab-discovery behavior. Message handlers are asynchronous and idempotent.

Manifest V3 workers can be suspended at any time. Future scan state must be either disposable or resumable from minimal data in `chrome.storage.session`.

The optional deeper-evidence flow requests access to only the current HTTP(S) origin, installs a bounded `webRequest` listener, reloads the tab once, and retains only an allowlist of main-document security headers. Header values are capped at 8 KiB each. The listener is removed on completion or timeout, and the optional origin permission is removed after every attempt. Redirects outside the granted origin remain incomplete rather than expanding access silently.

### Collector

`src/collector.ts` runs in Chrome's isolated world. It collects narrow structured facts and never reads input values, editable text, cookies, storage values, response bodies, or full HTML. Collection is capped at 100 forms and 500 script/frame resources.

URLs are minimized at collection time: fragments are removed and query values are replaced with `[REDACTED]`. The extension should never rely on later UI redaction as its first privacy boundary.

### Rule engine

`src/rules.ts` contains pure functions from observations to findings. Rules must report evidence, impact, recommendation, verification guidance, severity, and confidence. Heuristics use `potential`; direct observations use `observed`.

Rules never equate absence of evidence with safety. Every new rule requires positive, negative, and adversarial tests.

## Data model

`PageObservation` is the collector/service-worker boundary. `Finding` is the analysis/UI boundary. Both live in `src/model.ts`.

`HeaderObservation` contains only the response URL, status code, and allowlisted policy headers. `CoverageItem` records whether each capability completed, was not tested, was unavailable, or was inconclusive; absence of a finding is never used as a substitute for coverage.

Raw observations and the latest result are held in `chrome.storage.session` so a newly opened or resumed side panel can receive the action-triggered scan. This storage is memory-backed and cleared when the extension, browser, or session ends. As persistence evolves:

- use `chrome.storage.session` by default;
- apply the same redaction before storage and export;
- bind records to tab and document identity;
- expire or delete them when the scan completes, navigation invalidates them, or the user requests deletion.

## Permissions

Required permissions are deliberately limited:

- `activeTab`: temporary access after a user gesture;
- `scripting`: isolated collector injection;
- `storage`: reserved for ephemeral scan state and explicit settings.
- `sidePanel`: presents long-form findings without a constrained popup or nested scrolling region.
- `tabs` and `webNavigation`: bind results to the selected tab and invalidate stale scans on navigation.
- `webRequest`: observes allowlisted response-header metadata only during the explicit reload flow.

Optional host access is declared for HTTP(S), but no origin is granted by default. The side panel requests one current origin after the user chooses **Reload for headers**, and the service worker removes that grant after capture. Denied or revoked access fails the deeper scan without weakening the quick scan or claiming header coverage.

Do not add permanent `<all_urls>`, `cookies`, broader host permissions, or `downloads` without implementing a user-visible feature, documenting the new data access, and updating the threat model.

## Threat model

The inspected page is hostile. It may contain enormous documents, malformed URLs, misleading attributes, prototype modifications, or strings intended to exploit the extension UI. Every page-derived value is untrusted.

Security invariants:

1. Never execute page-derived strings.
2. Never expose privileged extension functions to page messages.
3. Never collect or persist credential values, cookie values, authorization headers, bodies, or storage values.
4. Bound collection by time, count, and size.
5. Cancel or isolate results when tab/document identity changes.
6. Bundle executable code; remote data must never become executable rules.
7. Keep optional permissions just-in-time and independently revocable.
8. Never retain response bodies or headers outside the explicit security-policy allowlist.

## Build and test

Vite creates a stable `dist/service-worker.js` plus hashed popup assets and copies `public/manifest.json`. TypeScript runs in strict mode. Tests use Node's built-in runner so the project needs no test framework dependency.

The extension should eventually add browser integration tests against a controlled fixture corpus, schema fuzzing, secret scanning, dependency auditing, SBOM generation, and Chrome Web Store policy checks.

## Near-term architectural decisions

- Plain TypeScript and DOM APIs are preferred until UI complexity justifies a framework.
- Rules remain pure and local.
- Network/header capture is a separate, explicit reload flow because `activeTab` alone cannot recover completed requests. Current capture is limited to the main document response.
- Project/CI scanning remains a separate product surface and evidence source.
