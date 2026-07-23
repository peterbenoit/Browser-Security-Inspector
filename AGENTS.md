# AGENTS.md

This file governs all automated implementation work in this repository. Read it together with `browser-security-inspector-extension-spec.md`, `architecture.md`, and `roadmap.md` before changing code.

## Product contract

PageSentry is a defensive, passive browser evidence inspector. It is not a vulnerability scanner, penetration-testing tool, or security certification.

Never:

- submit forms, click page controls, mutate application state, crawl, fuzz, replay requests, or automate exploits;
- read or retain input values, editable content, cookie values, authorization headers, request/response bodies, storage values, screenshots, or full DOM HTML;
- claim a page is secure, free of a vulnerability, compliant, or fully tested;
- turn remotely fetched data into executable logic;
- add telemetry, an account system, or a remote service without explicit owner approval.

## Working priorities

1. Protect users and inspected-page data.
2. Preserve the passive capability boundary.
3. Produce evidence-backed, honest findings.
4. Keep permissions and dependencies minimal.
5. Maintain a runnable vertical slice.
6. Improve precision before expanding rule count.

## Architecture rules

- Treat the inspected page and every page-derived object as hostile.
- Validate types, sizes, URLs, tab identity, frame identity, and document identity at privilege boundaries.
- Redact at collection time, before persistence, messaging, export, or logging.
- Insert captured evidence with `textContent`; do not use `innerHTML`.
- Use pure functions for rule evaluation.
- Keep collector schemas narrow and explicitly typed.
- Bound scans by resource count, total bytes, and elapsed time.
- Make service-worker operations idempotent and tolerant of Manifest V3 suspension.
- Default raw scan state to `chrome.storage.session`; history must be opt-in.
- Keep the quick scan top-level and `activeTab`-based until a feature explicitly justifies more access.

Any permission addition requires:

1. a concrete implemented feature;
2. owner approval when it expands page or browsing access;
3. an architecture/threat-model update;
4. user-facing permission and coverage language;
5. tests for denied, partial, and revoked permission states.

## Finding rules

Every finding must contain a stable rule ID, title, category, severity, confidence, status, evidence, impact, recommendation, and verification guidance.

- Use `observed` only for direct evidence.
- Use `potential` for heuristics or ambiguous context.
- Reserve critical/high severity for material issues with strong evidence.
- Do not infer CSRF protection from a token-shaped field.
- Do not infer package identity or vulnerability from a filename alone.
- Do not describe a library as “current” or “safe.”
- A check that could not run is `not tested`, never passed.

Each rule change needs positive, negative, and adversarial fixtures. Track false-positive implications in the change description.

## Development workflow

Before handing off a change:

```bash
npm run check
```

- Keep strict TypeScript clean.
- Update tests with behavior changes.
- Update `CHANGELOG.md` under `[Unreleased]`.
- Update `architecture.md` for component, trust-boundary, permission, schema, or persistence changes.
- Update `roadmap.md` when scope or milestone status changes.
- Update `README.md` when setup, commands, features, or limitations change.
- Inspect the built `dist/manifest.json` when permissions or entry points change.

Do not commit generated `dist/`, `node_modules/`, secrets, `.env` files, logs, or captured scan data.

## Dependencies

Prefer browser APIs, Node built-ins, and existing packages. Before adding a dependency:

- explain why native/existing capabilities are insufficient;
- review package ownership, release activity, install scripts, and transitive risk;
- install with `--ignore-scripts` unless a reviewed package explicitly requires scripts;
- commit the lockfile;
- run the full check and dependency audit;
- document material runtime dependencies in the architecture.

Do not use CDN scripts or remote code in the extension.

## Git behavior

- Preserve unrelated user changes.
- Use focused commits and imperative messages.
- Do not rewrite shared history, force-push, or run destructive Git commands without explicit approval.
- Do not publish, open a pull request, or create a release unless asked.

## Handoff format

Report:

- the user-visible outcome;
- files/components changed;
- tests and build commands run;
- remaining limitations or risks;
- the next roadmap item that is ready to implement.
