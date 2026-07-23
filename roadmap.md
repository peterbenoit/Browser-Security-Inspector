# Roadmap

This roadmap turns the broader specification into handoff-sized implementation increments. A phase is complete only when its exit criteria are met.

## Now: bootstrap vertical slice

- [x] Manifest V3 project with `activeTab`, `scripting`, and `storage`
- [x] User-triggered top-level DOM scan
- [x] Redacted, bounded observation schema
- [x] First transport, form, resource, and client-code rules
- [x] Evidence-first side-panel UI with a single scrolling surface
- [x] Rule unit tests and production build
- [x] Contributor and agent documentation

Exit: the unpacked extension builds, scans ordinary pages without mutation, and displays evidence-backed findings.

## Next: harden the Quick Scan foundation

- [x] Add scan IDs plus tab/document identity and navigation cancellation
- [x] Enforce byte and elapsed-time budgets in addition to count caps
- [x] Add schema validation at the collector/service-worker boundary
- [x] Expand URL and credential-like redaction with adversarial fixtures
- [x] Add accessible filters for severity, confidence, and category
- [x] Add JSON and Markdown export through a user-initiated object URL
- [x] Add an explicit coverage model for completed, unavailable, and inconclusive checks
- [ ] Build controlled safe/vulnerable fixture pages and browser integration tests

Exit: hostile or unusually large pages cannot escape defined resource budgets, and all collected fields have privacy tests.

## MVP: reload-based header and network evidence

- [x] Design a transparent “reload for deeper evidence” flow
- [x] Add short-lived observational `webRequest` capture for the main document
- [x] Request origin access only when needed and explain incomplete visibility
- [x] Evaluate CSP, HSTS, framing policy, nosniff, and Referrer-Policy
- [ ] Add context-aware Permissions-Policy evaluation
- [ ] Detect mixed resource references and insecure WebSocket endpoints
- [ ] Deduplicate findings and group third-party origins
- [ ] Persist only resumable ephemeral state in `chrome.storage.session`

Exit: network coverage and blind spots are explicit, listeners are removed after the capture window, and no request/response bodies or authorization headers are collected.

## Phase 2: developer depth

- [ ] Separate DevTools panel from Quick Scan
- [ ] Add bounded parser-based JavaScript analysis
- [ ] Add optional, time-bounded runtime sink observation
- [ ] Add optional cookie-attribute review without values
- [ ] Compare repeat scans
- [ ] Add SARIF export

Exit: deeper features are opt-in, narrowly permissioned, and visibly distinguished from passive Quick Scan evidence.

## Phase 3: advisory intelligence

- [ ] Establish defensible package fingerprint evidence
- [ ] Add opt-in OSV batch lookup for exact/high-confidence identities only
- [ ] Add KEV/NVD enrichment and source freshness
- [ ] Support suppressions with rationale and expiry

Exit: uncertain fingerprints cannot create definitive vulnerable-component findings, and no page data beyond normalized package identity/version leaves the browser.

## Phase 4: project and CI handoff

- [ ] Define a versioned export/correlation contract
- [ ] Build CLI/CI scanning for manifests, lockfiles, SBOMs, and source maps
- [ ] Integrate established SCA and authorized DAST tools
- [ ] Correlate runtime assets with build and deployment provenance

Exit: every result names its evidence source and confidence; browser, repository, CI, and authorized dynamic evidence are never silently blended.

## Deferred decisions

- License and publication model
- Chrome Web Store account and privacy-policy location
- Whether a React/Vue-style UI framework becomes justified
- Backend ownership and hosting for advisory lookup
- Enterprise authentication, retention, and policy distribution
