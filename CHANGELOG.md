# Changelog

All notable changes to PageSentry are documented here. The format follows Keep a Changelog, and versions follow Semantic Versioning once releases begin.

## [Unreleased]

### Added

- Initial Manifest V3 Chrome extension scaffold.
- Persistent Chrome side-panel presentation for scan results.
- Explicit coverage states for completed, untested, unavailable, and inconclusive checks.
- User-initiated reload scan for selected main-document security headers.
- CSP, framing, MIME sniffing, HSTS, and Referrer Policy findings.

### Fixed

- Open the side panel directly from the toolbar action instead of relying on persisted action behavior.
- Let Chrome enforce page access during script injection instead of misclassifying an active tab with a hidden URL as a protected page.
- Bind each scan to the exact tab that received the toolbar action's temporary `activeTab` grant instead of rediscovering a tab from the side-panel context.
- Start the initial scan inside the toolbar action handler and hand its result to the side panel through session storage, keeping injection inside Chrome's `activeTab` user-gesture boundary.
- Group cross-origin scripts without SRI into one informational finding with dynamic-hosting context.
- Capture security headers from the completed main-document response so intermediate navigation responses cannot produce false missing-header findings.
- Passive, user-triggered scan of the active top-level page.
- Bounded DOM collector that excludes field values and redacts URL values.
- Initial rules for HTTP transport, insecure password forms, sensitive GET forms, password autocomplete, cross-origin scripts without SRI, and inline event handlers.
- Evidence-first popup with severity counts, remediation, verification guidance, and coverage limitations.
- Strict TypeScript, Vite production build, and Node-based unit tests.
- Architecture, roadmap, README, and future-agent guidance.

### Security

- Kept page access user-triggered and removed permanent host access.
- Used `textContent` for all captured evidence rendering.
- Added count budgets and collection-time URL redaction.
- Replaced permanent `<all_urls>` access with a one-origin optional grant that is removed after each header-capture attempt.
- Restricted header capture to an allowlist with per-value size limits; no bodies, cookie values, or authorization headers are collected.

[Unreleased]: https://github.com/OWNER/pagesentry/compare/HEAD...HEAD
