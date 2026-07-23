import type { PageObservation } from "./model";

/**
 * Runs in the inspected page. Keep this function self-contained: Chrome serializes
 * it into the target context, so it cannot close over extension variables.
 */
export function collectPageObservation(): PageObservation {
  const MAX_FORMS = 100;
  const MAX_RESOURCES = 500;
  const MAX_ELEMENTS_SCANNED = 20_000;
  const MAX_OBSERVATION_BYTES = 300_000;
  const TIME_BUDGET_MS = 750;
  const sensitivePattern = /pass(word)?|secret|token|credit|card|cc-?num|cvv|ssn|social/i;

  const startedAt = performance.now();
  let budgetExceeded = false;
  const withinTimeBudget = (): boolean => {
    if (performance.now() - startedAt > TIME_BUDGET_MS) budgetExceeded = true;
    return !budgetExceeded;
  };

  // Kept in sync by hand with src/redact-text.ts's redactCredentialLikeText, which is
  // unit tested. This copy must stay inline: chrome.scripting.executeScript serializes
  // this whole function via toString() for injection, so it cannot import that module.
  const redactCredentialLikeText = (text: string): string =>
    text
      .replace(/[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "[REDACTED-JWT]")
      .replace(/\b[0-9a-fA-F]{16,}\b/g, "[REDACTED]")
      .replace(
        /\b(?=[A-Za-z0-9_-]{24,}\b)(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Z])[A-Za-z0-9_-]{24,}\b/g,
        "[REDACTED]"
      )
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED-EMAIL]")
      .replace(
        /\b(token|session|secret|apikey|api-key|auth|reset|verify|otp|confirm|password|credential|access)\/[^/?#\s]{2,}/gi,
        (_match, keyword: string) => `${keyword}/[REDACTED]`
      );

  const cleanUrl = (rawUrl: string): string => {
    try {
      const url = new URL(rawUrl, location.href);
      url.hash = "";
      for (const key of [...url.searchParams.keys()]) {
        url.searchParams.set(key, "[REDACTED]");
      }
      url.pathname = redactCredentialLikeText(url.pathname);
      return url.toString();
    } catch {
      return "[INVALID URL]";
    }
  };

  const forms = withinTimeBudget()
    ? Array.from(document.forms)
        .slice(0, MAX_FORMS)
        .map((form) => {
          const fields = Array.from(form.elements).filter(
            (element): element is HTMLInputElement => element instanceof HTMLInputElement
          );
          const password = fields.find((field) => field.type === "password");
          return {
            action: cleanUrl(form.action || location.href),
            method: (form.method || "get").toUpperCase(),
            hasPassword: Boolean(password),
            sensitiveFieldCount: fields.filter((field) =>
              sensitivePattern.test(`${field.type} ${field.name} ${field.id} ${field.autocomplete}`)
            ).length,
            passwordAutocomplete: password?.autocomplete || null
          };
        })
    : [];
  if (document.forms.length > MAX_FORMS) budgetExceeded = true;

  const scripts = withinTimeBudget()
    ? Array.from(document.scripts)
        .filter((script) => script.src)
        .map((script) => ({
          url: cleanUrl(script.src),
          kind: "script" as const,
          integrity: script.integrity || null,
          crossOrigin: new URL(script.src, location.href).origin !== location.origin
        }))
    : [];

  const frames = withinTimeBudget()
    ? Array.from(document.querySelectorAll("iframe[src]")).map((frame) => {
        const src = (frame as HTMLIFrameElement).src;
        return {
          url: cleanUrl(src),
          kind: "iframe" as const,
          integrity: null,
          crossOrigin: new URL(src, location.href).origin !== location.origin
        };
      })
    : [];

  const resources = [...scripts, ...frames];
  if (resources.length > MAX_RESOURCES) budgetExceeded = true;

  // A live collection avoids materializing every element into an array up front;
  // scan bails as soon as either the element or time budget is exceeded.
  let inlineHandlerCount = 0;
  if (withinTimeBudget()) {
    const allElements = document.getElementsByTagName("*");
    const elementsToScan = Math.min(allElements.length, MAX_ELEMENTS_SCANNED);
    if (allElements.length > MAX_ELEMENTS_SCANNED) budgetExceeded = true;

    for (let index = 0; index < elementsToScan; index += 1) {
      if (index % 500 === 0 && !withinTimeBudget()) break;
      const attributes = allElements[index]?.attributes;
      if (!attributes) continue;
      for (const attribute of attributes) {
        if (/^on/i.test(attribute.name)) inlineHandlerCount += 1;
      }
    }
  }

  const observation: PageObservation = {
    pageUrl: cleanUrl(location.href),
    title: redactCredentialLikeText(document.title).slice(0, 200),
    forms,
    resources: resources.slice(0, MAX_RESOURCES),
    inlineScriptCount: withinTimeBudget()
      ? Array.from(document.scripts).filter((script) => !script.src && script.textContent?.trim()).length
      : 0,
    inlineHandlerCount,
    collectedAt: new Date().toISOString(),
    budgetExceeded
  };

  // Last-resort byte cap: a page with unusually long URLs/titles could still
  // produce an oversized payload despite the count caps above.
  if (JSON.stringify(observation).length > MAX_OBSERVATION_BYTES) {
    observation.resources = observation.resources.slice(0, Math.floor(observation.resources.length / 2));
    observation.forms = observation.forms.slice(0, Math.floor(observation.forms.length / 2));
    observation.budgetExceeded = true;
  }

  return observation;
}
