# Browser Security Inspector: Chrome Extension Specification

**Status:** Product and technical proposal  
**Target platform:** Chrome, Manifest V3  
**Research date:** July 23, 2026  
**Working name:** PageSentry

## Executive summary

A useful browser-based security inspector is feasible, but it should be positioned as a **page-observation and developer-assistance tool**, not a vulnerability scanner or penetration test.

The extension can reliably inventory what a browser receives and renders: DOM structure, forms, script and iframe references, transport state, many response headers, cookies visible through approved APIs, mixed content, source maps, Subresource Integrity attributes, and network destinations. It can also identify suspicious code patterns and sometimes identify a library and version.

It cannot reliably assess server-side authorization, SQL/command injection, business-logic flaws, server configuration beyond exposed behavior, secrets stored only on the server, the complete dependency graph, or whether a version-matched vulnerability is actually reachable. Those checks require source access, authenticated testing, a backend scanner, or CI tooling.

The recommended product has two deliberately separate modes:

1. **Quick Scan:** a user-triggered, privacy-preserving extension scan of the active tab.
2. **Project Scan:** an optional handoff to repository/CI and authorized dynamic-testing tools for checks the browser cannot perform.

Results should be presented as evidence-backed findings with confidence labels—not as a single “secure/insecure” score.

## Product principles

- **Observe before probing.** The default scan is passive and must not submit forms, mutate application state, fuzz parameters, or replay authenticated requests.
- **User gesture and narrow access.** Scan only the active tab after the user clicks the extension.
- **Evidence, not certainty.** Every finding states what was observed, why it matters, confidence, and what would verify it.
- **No page secrets in telemetry.** Local analysis is the default. Remote lookups receive package identifiers and versions only when the user enables them.
- **Separate page findings from project findings.** A loaded asset is not the same thing as a declared dependency.
- **No exploit automation.** The extension is a defensive inspection tool, not an attack framework.
- **No false assurance.** Passing a scan means only that the implemented checks found no evidence on that page load.

## Threat model

### Assets to protect

- Session credentials and authentication tokens
- Personal, financial, health, and business data entered or displayed in a page
- Integrity of page scripts and third-party resources
- User trust in forms and navigation
- The extension’s own privileges, local results, and update channel

### Relevant attackers

- A compromised or malicious third-party script
- An attacker exploiting unsafe DOM data flows
- A network or hosting misconfiguration exposing insecure resources
- A supply-chain attacker targeting an outdated client library
- A malicious page attempting to deceive or compromise the extension

### Out of scope

- Proving that a site is secure
- Automated exploitation
- Credential attacks
- High-volume crawling or unauthenticated internet scanning
- Testing systems without the operator’s authorization
- Server, cloud, container, mobile, or native application security

## Current state of browser-based inspection

Browser tooling already covers pieces of this problem:

- **Chrome DevTools** exposes the DOM, sources, cookies/storage, security state, and network traffic. A DevTools extension can read HAR-style network entries and loaded resource content, although opening DevTools after load can miss earlier requests.
- **Lighthouse** audits performance, accessibility, SEO, and best practices. Its findings are useful signals, but it is not a full application-security scanner.
- **OWASP ZAP and similar DAST tools** crawl, replay, mutate, and actively test HTTP behavior. They belong in an authorized desktop, backend, or CI workflow rather than a low-permission browser extension.
- **SCA tools** such as OSV-Scanner, Dependabot, npm audit, and language-specific scanners inspect manifests, lockfiles, SBOMs, or repositories. They have much better package identity and version evidence than runtime fingerprinting.
- **Security-header analyzers and CSP evaluators** can assess public HTTP response policies, but their results still require application context and may not see authenticated or conditional behavior.

The product opportunity is not to replace these tools. It is to create a coherent, low-friction view of **what this browser tab reveals now**, then route deeper questions to the correct tool.

## Capability boundary

### Inspectable in the extension

| Area | Realistic inspection | Important caveat |
|---|---|---|
| Page and frame DOM | Forms, inputs, links, scripts, iframes, inline event handlers, dangerous attributes, autocomplete hints | Cross-origin frames require separate host access and may remain opaque |
| Forms | HTTPS action, cross-origin submission, method, password handling hints, CSRF-token indicators, sensitive fields using GET, target behavior | The presence or absence of a token-like field does not prove CSRF protection |
| Loaded resources | Script/style/iframe URLs, origins, SRI attributes, module/classic type, source-map references | Dynamically generated or already completed activity may be missed |
| Network metadata | Request/response URLs, methods, resource types, status, selected headers, redirects, timing | MV3 `webRequest` is observational for most store extensions; some headers and protocol details are hidden |
| Response policies | CSP, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, framing policy, COOP/COEP/CORP | A header’s suitability depends on the application; meta-delivered CSP has different constraints |
| Transport | HTTPS, mixed active/passive content, insecure form action, insecure WebSocket handshake | The extension does not independently validate the entire TLS configuration |
| Cookies | Secure, HttpOnly, SameSite, domain/path, expiration when cookie permission is explicitly granted | Cookie values should never be displayed or persisted; partitioning and server behavior complicate conclusions |
| Client code heuristics | `eval`, `new Function`, string timers, `document.write`, HTML injection sinks, postMessage patterns, source-map exposure | Pattern matching cannot establish attacker-controlled data flow and minified bundles create noise |
| Runtime instrumentation | Optional, time-bounded observation of selected sink calls and `postMessage` listeners in the page’s MAIN world | Injection can change timing; page-controlled data must be treated as untrusted |
| Third parties | Destination/origin inventory, trackers, externally hosted scripts, untrusted iframe characteristics | “Third party” is not synonymous with malicious |
| Library fingerprinting | Known global variables, URL conventions, banners, hashes, source-map package metadata | Bundling, backports, forks, tree-shaking, and stripped banners make identity uncertain |
| Known-vulnerability lookup | Query a vulnerability feed after a package and exact version are identified | A name/version match is not proof of reachability or exploitability |

### Requires a backend, local companion, or CI

| Check | Why it does not belong solely in the extension | Recommended tool class |
|---|---|---|
| Full dependency vulnerability scan | The page does not expose lockfiles, transitive dependencies, build variants, or server packages | OSV-Scanner, package-manager audit, SCA in CI |
| “Are all scripts current?” | “Latest” may be incompatible, intentionally pinned, forked, backported, or not identifiable | Renovation bot/SCA using repository manifests and release policy |
| SQL, NoSQL, command, template, and server-side injection | Requires controlled payloads and observation of server behavior or source-to-sink analysis | Authorized DAST, SAST, code review |
| Broken access control/IDOR | Requires multiple identities, object relationships, and server-side authorization testing | Integration tests, API tests, authorized manual/DAST testing |
| Authentication/session design | A page view cannot establish rotation, invalidation, MFA, rate limits, or token validation | Backend tests, architecture review, identity-provider configuration review |
| CSRF verification | Cookie attributes and token-shaped inputs are only indirect signals | Server/integration tests using state-changing requests |
| CORS exploitability | One observed response does not enumerate origin reflection, credentials, preflight, or endpoint differences | Purpose-built API/DAST tests |
| SSRF, file upload, deserialization, path traversal | Requires safe server-side test cases and controlled infrastructure | Authorized DAST and integration tests |
| Secret scanning | Runtime bundles cover only accidentally shipped client secrets, not repository history or backend configuration | Gitleaks/TruffleHog/Secretlint and provider-side validation |
| Malware analysis | Static patterns are inadequate for malicious behavior and evasion | Sandbox, reputation service, endpoint/browser protection |
| TLS and DNS posture | Browser APIs expose only part of certificate, protocol, DNS, and edge configuration | External TLS/DNS scanner or controlled backend |
| Multi-page coverage | A tab scan sees one navigation state and one role | CI crawler, authenticated DAST, scripted browser journeys |

## Finding model

Do not reduce the report to a grade. Each finding should contain:

```json
{
  "ruleId": "FORM-001",
  "title": "Password form submits to an insecure origin",
  "category": "forms",
  "severity": "high",
  "confidence": "high",
  "status": "observed",
  "evidence": {
    "pageUrl": "https://example.test/login",
    "selector": "form#login",
    "observedValue": "http://auth.example.test/session"
  },
  "impact": "Credentials may be exposed in transit.",
  "recommendation": "Submit the form only to HTTPS and redirect HTTP to HTTPS.",
  "verification": "Inspect the final network request and deployment configuration.",
  "references": [],
  "firstSeen": "ISO-8601 timestamp"
}
```

### Severity

- **Critical:** reserve for direct, high-confidence exposure such as a credential form posting over HTTP. Avoid critical ratings for heuristic patterns.
- **High:** likely material weakness with strong evidence.
- **Medium:** meaningful weakness or defense gap requiring context.
- **Low:** limited-risk issue or hardening opportunity.
- **Info:** inventory or context, not a vulnerability.

### Confidence

- **High:** directly observed browser behavior or unambiguous configuration.
- **Medium:** strong heuristic with plausible alternatives.
- **Low:** fingerprint or pattern match requiring source/backend confirmation.

### Status vocabulary

- **Observed:** direct evidence exists.
- **Potential:** heuristic evidence exists.
- **Not observed:** the check ran but found no evidence.
- **Not tested:** capability or permission was unavailable.
- **Inconclusive:** conflicting or incomplete evidence.

## Rule catalog

### MVP: high-value, low-risk checks

#### Transport and navigation

- Page delivered over HTTP.
- HTTPS page loads active content over HTTP.
- Form containing password or sensitive-looking fields submits to HTTP.
- WebSocket handshake uses `ws:` from a secure page.
- Sensitive values appear in the page URL using conservative key-name matching; redact values in all output.
- Cross-origin form target is clearly identified.

#### Forms

- Sensitive form uses GET.
- Password input lacks an appropriate `autocomplete` value; classify as best-practice guidance, not a vulnerability.
- Password input exists outside a form or form has an ambiguous target.
- New-window form/link behavior lacks `noopener` protection where relevant to the browser behavior being tested.
- CSRF protection is **unknown** unless evidence is available. A token-shaped hidden field may be reported as an indicator, never as proof.
- File inputs are inventoried with accept restrictions; note that client-side restrictions do not enforce server validation.

#### Headers and browser policies

- CSP absent, report-only only, malformed, or includes notable weakening tokens such as broad wildcards, `unsafe-eval`, or `unsafe-inline`.
- Framing protection absent: no effective `frame-ancestors` and no applicable legacy X-Frame-Options.
- `X-Content-Type-Options: nosniff` absent.
- Referrer-Policy absent or unusually permissive.
- Permissions-Policy absent or grants sensitive capabilities broadly; absence alone should normally be informational.
- HSTS absent on HTTPS. Do not claim HSTS is usable on HTTP or prove preload status without a dedicated source.
- COOP/COEP/CORP inventory and context-aware guidance, not blanket failure.
- Cookie flags checked only in an optional “enhanced session review” permission mode; never retain values.

#### Scripts and resources

- Cross-origin executable script lacks SRI; mark as a supply-chain hardening issue, with exceptions/context for resources that change dynamically.
- SRI is present but malformed or incompatible with the request mode.
- Inline script and inline event-handler inventory.
- Source maps are publicly referenced or retrievable; informational by default because maps are not inherently secrets.
- Script has no stable version evidence; report “unknown,” not “current.”
- Duplicate or conflicting versions of the same confidently identified library.
- Third-party origins grouped by executable, frame, data connection, and passive resource.

#### Static client-code heuristics

Only inspect resource content that Chrome exposes and cap size/time. Rules include:

- Direct `eval()` and aliased or indirect eval indicators.
- `new Function()`.
- String arguments to `setTimeout`/`setInterval`.
- `document.write()`/`writeln()`.
- Assignments or calls involving `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `srcdoc`, and jQuery-style HTML sinks.
- Dynamic script creation with a nonliteral or remote source.
- `postMessage("*")` and message listeners lacking an obvious origin check.
- DOM sources (`location`, URL parameters, referrer, message data, storage) near dangerous sinks.
- Hard-coded strings shaped like credentials or private keys, using high-precision patterns and mandatory redaction.

These are leads for manual review. Without parsing and data-flow analysis, a match is not an XSS or secret disclosure finding.

### Phase 2 checks

- JavaScript parser-based analysis using a bundled parser and local rule engine.
- Same-function and limited interprocedural source-to-sink tracking.
- Runtime sink observation, disabled by default and clearly marked as instrumentation.
- CSP directive evaluator with browser-version-aware semantics.
- Dependency fingerprints from source maps, package banners, globals, URL patterns, and cryptographic hashes.
- OSV batch lookup only for exact or high-confidence package/version pairs.
- CISA Known Exploited Vulnerabilities enrichment when a mapped CVE is present.
- Comparison between repeat scans to show new origins, scripts, headers, and findings.
- Export to JSON, SARIF, and Markdown.

### Checks to reject or reframe

- **“This page is secure.”** Never claim this.
- **“No XSS exists.”** Report only observed dangerous patterns or tested behavior.
- **“Library is latest.”** Prefer “identified version,” “known affected version,” and “newer release observed in registry,” each with evidence and context.
- **“Form follows best practices” as one boolean.** Report individual transport, semantics, policy, and handling signals.
- **Automatic form fuzzing in MVP.** This can alter data, trigger email/payment/admin actions, or violate authorization.
- **Automatic credential or token capture.** Never collect field values, request bodies, or cookie values.

## Proposed architecture

```text
User click
   |
   v
Extension action / side panel
   |
   +--> Service worker: scan coordinator and permission broker
   |       |
   |       +--> Content script (ISOLATED world): DOM and form inventory
   |       +--> Optional MAIN-world probe: narrowly scoped runtime facts
   |       +--> webRequest observer: request/response metadata during reload
   |       +--> Local analysis worker: parsers, rules, redaction
   |       +--> chrome.storage.session: ephemeral scan state
   |
   +--> Results UI: evidence, confidence, remediation, export
   |
   +--> Optional vulnerability broker
           |
           +--> package name + exact version only
           +--> OSV / KEV enrichment
```

### Components

#### Action popup or side panel

- Starts a Quick Scan.
- Explains whether a reload is required to capture complete network evidence.
- Displays progress and clearly distinguishes “not tested” from “passed.”
- Keeps findings filterable by severity, confidence, category, frame, and origin.

#### Service worker

- Coordinates scans and short-lived listeners.
- Requests optional permissions just in time.
- Normalizes and deduplicates findings.
- Enforces time, byte, and resource-count budgets.
- Owns export and deletion.

Manifest V3 workers are event-driven and not persistent. The scan must tolerate worker suspension by storing only minimal resumable state and making operations idempotent.

#### Isolated content script

- Walks the DOM without reading input values.
- Inventories forms, controls, links, scripts, frames, and relevant attributes.
- Uses stable selectors that favor IDs and structural paths while avoiding user content.
- Serializes a narrow schema—not arbitrary DOM HTML—to the service worker.

#### Optional MAIN-world probe

Use `chrome.scripting.executeScript({world: "MAIN"})` only for facts unavailable from the isolated world. The page can tamper with returned values, so all output is untrusted. Avoid `chrome.devtools.inspectedWindow.eval` in the Quick Scan design because Chrome itself describes it as powerful and dangerous when page JavaScript state is unnecessary.

Runtime wrapping should be opt-in, installed before reload, limited to named sinks, and fully removed after the capture window. It must never block or change page calls.

#### Network observer

Use `chrome.webRequest` for observation after explicit activation. In Manifest V3, blocking webRequest is unavailable to most store extensions. To see subresources, Chrome may require host access to both the initiator and requested destination, so the UI must report incomplete visibility rather than silently treating unseen traffic as safe.

An alternative advanced interface is a DevTools panel using `chrome.devtools.network`. It provides HAR-style entries and response bodies on request, but it requires DevTools to be open and may miss requests that completed before it opened. This is a better Phase 2 “Developer Mode” than an MVP dependency.

#### Local analysis engine

- Versioned rules packaged with the extension.
- No dynamically executed remote rules.
- Pure functions over bounded, redacted observations.
- Parser runs in a worker or sandboxed local context with strict limits.
- Rules have fixtures, false-positive examples, severity rationale, and references.

Chrome Web Store Manifest V3 policy requires extension logic to be self-contained and prohibits fetching remote code or interpreting remote commands. Remote data may enrich findings, but it must not become executable rule logic.

#### Optional vulnerability broker

Preferred implementation:

- The client sends only normalized ecosystem, package name, and exact version.
- A small backend batches and caches OSV queries, adds feed timestamps, and rate-limits abuse.
- The broker returns advisory data—not executable logic.
- Direct-to-OSV mode may be offered for transparency, subject to extension host permissions and service availability.
- NVD should be supplemental for CVE/CVSS/CPE context, not the primary package-version matcher.
- KEV should be used as prioritization context for known exploitation, not as proof that the observed page is exploitable.

## Permissions

### MVP required permissions

```json
{
  "manifest_version": 3,
  "permissions": [
    "activeTab",
    "scripting",
    "storage"
  ],
  "action": {
    "default_title": "Scan this page"
  },
  "background": {
    "service_worker": "service-worker.js",
    "type": "module"
  }
}
```

- **`activeTab`:** temporary access to the current tab after a user gesture; preferable to `<all_urls>`.
- **`scripting`:** inject the bounded DOM collector into the activated tab.
- **`storage`:** save settings and optionally local scan summaries. Prefer `storage.session` for raw observations.

### Optional permissions by feature

- **`webRequest`:** observe network lifecycle and selected headers.
- **Optional host permissions:** requested per origin or scan session to observe subresources and fetch permitted resource content.
- **`cookies`:** enhanced cookie-attribute review. Never read, display, transmit, log, or persist cookie values.
- **`downloads`:** unnecessary if export can use a user-initiated browser download via an object URL; add only if implementation proves it necessary.
- **`devtools_page`:** only for the separate Phase 2 DevTools panel.

Avoid `<all_urls>` as a required permission. Chrome recommends `activeTab` as a temporary, user-invoked alternative, and Chrome Web Store policy requires the narrowest permissions necessary.

### Restricted pages

The extension cannot scan privileged browser pages such as `chrome://` pages, the Chrome Web Store, or other protected surfaces. Local files require explicit user enablement. PDF viewers, fenced frames, extension pages, and cross-origin frames may be partly or wholly inaccessible.

## Data sources

| Source | Use | Notes |
|---|---|---|
| OSV.dev API | Package/version vulnerability matching | Designed for ecosystem package versions and batch queries; best primary source after reliable identification |
| OSV database exports | Offline or backend cache | Useful for privacy-preserving enterprise deployment; track source licenses and update timestamps |
| CISA KEV Catalog | Exploitation-priority enrichment | Applies only after a credible CVE mapping |
| NVD CVE API | CVSS, CWE, CPE, and CVE enrichment | CPE matching can be broad or ambiguous; enrichment can lag or change |
| Browser/MDN compatibility data | Header and platform semantics | Bundle a reviewed snapshot; do not execute remote rules |
| Public package registries | Release metadata | “Newest release” is not automatically the correct or secure upgrade |
| Curated local fingerprint database | Runtime library detection | Every signature needs provenance, confidence, and tests |

Do not query a vulnerability database with guesses derived only from a filename such as `app.min.js`. Require an ecosystem, normalized package name, and exact or bounded version evidence. If identity is uncertain, show the fingerprint evidence without CVE matching.

## Privacy and security requirements

### Data minimization

The collector must not read:

- Input, textarea, or editable-element values
- Cookie values
- Authorization headers
- Request or response bodies by default
- Local/session storage values
- Full DOM HTML
- Screenshot pixels
- Clipboard content

Names, IDs, URLs, selectors, headers, and source text can also contain secrets or personal data. Apply redaction before persistence or export:

- Strip URL fragments.
- Replace query values with `[REDACTED]` by default; retain parameter names.
- Redact credential-like strings and high-entropy tokens.
- Do not include text content in selectors.
- Hash origin-scoped identifiers when raw values are unnecessary.

### Local-first behavior

- Run DOM, header, and code-pattern checks locally.
- Make remote advisory lookup opt-in during onboarding and independently disableable.
- Show exactly what fields will leave the browser.
- Provide a one-click “Delete all scan data.”
- Default retention to the current session; history is opt-in.
- Disable collection and persistence in incognito unless the user explicitly enables the extension there; never retain incognito scan history.

### Extension self-defense

- Treat every message and object from a page context as attacker-controlled.
- Validate schemas, lengths, types, URLs, and frame/tab identity at each message boundary.
- Do not expose privileged extension functions to arbitrary page messages.
- Use a strict extension-page CSP and no remote scripts.
- Bundle and pin dependencies; generate an SBOM; run SCA and tests in CI.
- Sanitize all evidence rendered in the result UI; never insert page data through `innerHTML`.
- Cap source inspection per resource and per scan to resist memory/CPU denial of service.
- Cancel work when the tab navigates or the document ID changes.
- Sign backend responses where an enterprise policy requires integrity, while keeping all decision logic local and reviewable.

### Publication disclosures

The Chrome Web Store listing and privacy policy should state:

- Which page data is accessed
- That scans begin only after a user action
- Which data, if any, is sent to advisory services
- Retention and deletion behavior
- Why each permission is required
- That the tool does not certify application security

## MVP scope

### Included

- User-click Quick Scan for the active top-level page
- Isolated-world DOM and form inventory
- HTTPS, mixed-resource reference, and insecure-form checks
- DOM-visible script, iframe, link, and SRI inventory
- Inline handler and high-signal dangerous-API heuristics in inline scripts
- Header capture for the main document during an optional user-approved reload
- CSP, HSTS, framing, nosniff, referrer, and permissions-policy checks
- Third-party origin inventory
- Evidence, severity, confidence, limitations, and remediation for every finding
- Local JSON and Markdown export
- “Not tested” coverage summary
- No account, backend, crawling, form submission, or telemetry

### Explicitly excluded

- Vulnerability database lookups
- Full external script-body download and parsing
- Cookie permission
- Runtime monkey-patching
- DevTools panel
- Active attacks, fuzzing, replay, crawling, or login automation
- Security grade or compliance certification

### MVP acceptance criteria

- No required `<all_urls>` permission.
- No field values, cookie values, authorization headers, or request bodies are accessed.
- A scan never submits, clicks, navigates, or mutates page/application state.
- Navigation cancels or isolates the prior scan using tab and document identity.
- Each rule has positive, negative, and adversarial fixtures.
- The UI never renders captured evidence as executable HTML.
- A scan of a hostile, very large, or malformed page remains within defined CPU, memory, resource-count, and time budgets.
- Results distinguish unavailable permissions and incomplete frame/network coverage.
- Export applies the same redaction policy as the UI.

## Roadmap

### Phase 0: validation and rule design (2–3 weeks)

- Interview frontend, AppSec, and agency developers.
- Build a labeled corpus of safe and intentionally vulnerable pages.
- Define rule IDs, evidence schemas, confidence criteria, and false-positive budgets.
- Prototype `activeTab` collection and validate protected-page/cross-frame behavior.
- Complete a privacy threat model and Chrome Web Store policy review.

**Exit:** twenty high-confidence rules have fixtures and useful remediation; no rule implies proof beyond its evidence.

### Phase 1: local Quick Scan MVP (4–6 weeks)

- Ship action/side-panel UI, coordinator, isolated DOM collector, and local rules.
- Add optional reload-based main-document header capture.
- Add coverage report, redaction, local export, cancellation, and resource budgets.
- Dogfood on owned applications and a controlled test corpus.

**Exit:** zero known sensitive-value collection, stable scans on representative sites, and measured false-positive rates accepted by pilot users.

### Phase 2: developer depth (6–8 weeks)

- Add a DevTools panel for HAR-backed inspection and on-demand resource content.
- Add bundled JavaScript parsing and bounded static analysis.
- Add optional cookie-attribute inspection.
- Add scan comparison and SARIF export.
- Expand frame handling with per-origin permission prompts.

**Exit:** deeper mode is clearly separated from Quick Scan, permissions are just-in-time, and every added signal has coverage/limitations displayed.

### Phase 3: advisory intelligence (4–6 weeks)

- Add high-confidence package fingerprinting.
- Add optional OSV batch queries and local/enterprise cache mode.
- Add KEV and NVD enrichment.
- Add advisory freshness, withdrawn status, mapping evidence, and suppressions with expiry.

**Exit:** no advisory is shown without package/version evidence; uncertain fingerprints cannot produce definitive vulnerable-component findings.

### Phase 4: project and CI integration (6–10 weeks)

- Define a signed export contract linking page observations to repository scans.
- Provide a CLI or CI action for lockfiles, SBOMs, source maps, headers, and browser journeys.
- Integrate OSV-Scanner or equivalent SCA rather than reimplementing ecosystem resolution.
- Add authorized baseline journeys using Playwright and route active testing to ZAP or an equivalent DAST tool.
- Correlate runtime-loaded assets with build artifacts and deployment provenance.

**Exit:** project results clearly identify their source—browser observation, repository evidence, CI test, or authorized DAST—and never blend confidence silently.

### Phase 5: enterprise controls

- Self-hosted advisory mirror and policy bundles shipped as data under a fixed local rule schema.
- Organization baselines, approved-origin lists, signed result attestations, and retention controls.
- SSO and team reporting only after a separate privacy/security review.

## Testing strategy

### Unit and rule tests

- One fixture per supported browser behavior and policy variation.
- Counterexamples for every heuristic.
- Redaction tests using tokens, emails, query strings, IDs, and malicious HTML.
- Schema fuzzing for page-to-extension messages.

### Integration tests

- Same-origin and cross-origin iframes.
- SPA navigation and document replacement.
- Redirect chains, service workers, cached resources, CSP variations, and failed requests.
- Minified, huge, malformed, Unicode, and source-mapped scripts.
- Hostile pages that override globals, mutate prototypes, flood messages, or return deceptive probe data.

### Security tests for the extension

- DOM XSS review of all result rendering.
- Permission-boundary and confused-deputy tests.
- Dependency, secret, and SBOM scans in CI.
- Static analysis and Chrome Web Store policy checks.
- Manual review of every remote endpoint and every logged field.

### Quality metrics

- Precision per rule on the labeled corpus
- Percentage of findings with actionable evidence
- Percentage of scans with incomplete network/frame visibility
- Scan p50/p95 duration and memory
- Sensitive-data redaction failures: target zero
- User dismissal/suppression rate per rule
- Advisory mappings later corrected or withdrawn

## Key limitations to show in the product

1. The extension sees one browser, one page state, one user role, and one observation window.
2. Browser-visible evidence does not reveal the server’s implementation.
3. Absence of a header is not automatically an exploitable vulnerability; presence is not proof of safety.
4. Static JavaScript patterns do not establish untrusted data flow.
5. Runtime instrumentation can miss calls made before installation and can be detected or altered by the page.
6. Library fingerprinting may be wrong, and version matching does not establish reachability.
7. Cross-origin frames, protected pages, caches, service workers, WebSockets, WebTransport, and extension permission boundaries create blind spots.
8. Testing authenticated pages means observations may contain sensitive metadata even when values are excluded.
9. A clean scan is not a penetration test, code review, compliance assessment, or certification.

## Recommended product language

Use:

> PageSentry inspects security-relevant evidence exposed to your browser and identifies items worth fixing or verifying.

Avoid:

> PageSentry proves this site is secure.

For an empty report:

> No findings were produced by the checks completed for this page load. This does not cover server-side behavior, authorization, the full dependency graph, or unobserved application states.

## Decision summary

Build the MVP as a **local, user-triggered evidence collector** with `activeTab`, `scripting`, and storage only. Make the optional reload/network capture transparent. Defer CVE lookups until package identity is defensible. Keep active testing and repository analysis outside the extension, but design export and correlation formats from the start.

The extension becomes valuable by being honest about its boundary: fast browser evidence now, deeper verified testing through project tooling later.

## Primary references

### Chrome extension platform

- Chrome, [The `activeTab` permission](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)
- Chrome, [Protect user privacy](https://developer.chrome.com/docs/extensions/develop/security-privacy/user-privacy)
- Chrome, [`chrome.scripting`](https://developer.chrome.com/docs/extensions/reference/api/scripting)
- Chrome, [Content scripts and isolated worlds](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)
- Chrome, [`chrome.webRequest`](https://developer.chrome.com/docs/extensions/reference/api/webRequest)
- Chrome, [`chrome.devtools.network`](https://developer.chrome.com/docs/extensions/reference/api/devtools/network)
- Chrome, [`chrome.devtools.inspectedWindow`](https://developer.chrome.com/docs/extensions/reference/api/devtools/inspectedWindow)
- Chrome Web Store, [Additional requirements for Manifest V3](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements)
- Chrome Web Store, [User data and minimum-permission FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)

### Security standards and data

- OWASP, [Web Security Testing Guide](https://owasp.org/www-project-web-security-testing-guide/)
- OWASP, [Secure Headers Project](https://owasp.org/www-project-secure-headers/)
- OWASP, [ZAP](https://www.zaproxy.org/)
- OSV, [API documentation](https://google.github.io/osv.dev/api/)
- OSV, [Data sources](https://google.github.io/osv.dev/data/)
- OSV, [OSV-Scanner](https://google.github.io/osv-scanner/)
- NIST, [NVD Vulnerability API](https://nvd.nist.gov/developers/vulnerabilities)
- CISA, [Known Exploited Vulnerabilities Catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog)
- MDN, [Subresource Integrity](https://developer.mozilla.org/docs/Web/Security/Defenses/Subresource_Integrity)
- Chrome, [Lighthouse](https://developer.chrome.com/docs/lighthouse)

