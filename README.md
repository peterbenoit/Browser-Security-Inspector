# PageSentry

PageSentry is a local, user-triggered Chrome extension that inspects security-relevant evidence exposed by the active page. It is a page-observation and developer-assistance tool—not a vulnerability scanner, penetration test, or security certification.

The current vertical slice scans the top-level DOM for:

- HTTP pages and insecure password-form targets
- Sensitive-looking forms using GET
- Password autocomplete guidance
- Grouped inventory of cross-origin scripts without Subresource Integrity
- Inline event-handler inventory

An optional **Reload for headers** action requests temporary access to the current origin, reloads once, and evaluates selected main-document response headers: CSP, HSTS, framing protection, MIME sniffing protection, and Referrer Policy. The origin grant is removed after the capture attempt.

It deliberately does not read field values, cookies, request bodies, storage values, screenshots, or full DOM HTML. URL fragments are removed and query values are redacted before they reach the extension.

## Requirements

- Node.js 22 or newer
- npm 11 or newer
- A Chromium browser that supports Manifest V3

## Get started

```bash
npm install --ignore-scripts
npm run check
```

Then:

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select this repository's `dist` directory.
5. Open a normal web page and select PageSentry in the extensions toolbar.
6. PageSentry opens in Chrome's side panel; choose **Scan this page**.

Use `npm run dev` while developing. Vite rebuilds `dist` when source files change; reload the extension from `chrome://extensions` after a rebuild.

## Project guide

- [Architecture](architecture.md) describes components, trust boundaries, and design decisions.
- [Roadmap](roadmap.md) defines the implementation sequence and exit criteria.
- [Changelog](CHANGELOG.md) records notable changes.
- [Agent guidance](AGENTS.md) sets the rules for future implementation agents.
- [Original specification](browser-security-inspector-extension-spec.md) is the product and technical source of truth.

## Current limitations

The quick scan covers only the active tab's top-level DOM at one moment. The optional reload observes selected headers on the top-level document only; it does not capture subresource activity, cross-origin frame contents, external script bodies, cookies, or server-side behavior. Coverage states in each result distinguish completed, untested, unavailable, and inconclusive checks. A result with no findings does not mean the page is secure.

## Commands

| Command | Purpose |
|---|---|
| `npm run build` | Type-check and build the unpacked extension |
| `npm run test` | Run rule-engine tests with Node's built-in test runner |
| `npm run check` | Run tests and a production build |
| `npm run dev` | Rebuild continuously during development |

## License

No license has been selected yet. Treat the code as all rights reserved until that decision is made.
