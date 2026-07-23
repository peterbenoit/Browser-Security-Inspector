import type { PageObservation } from "./model";

/**
 * Runs in the inspected page. Keep this function self-contained: Chrome serializes
 * it into the target context, so it cannot close over extension variables.
 */
export function collectPageObservation(): PageObservation {
  const MAX_FORMS = 100;
  const MAX_RESOURCES = 500;
  const sensitivePattern = /pass(word)?|secret|token|credit|card|cc-?num|cvv|ssn|social/i;

  const cleanUrl = (rawUrl: string): string => {
    try {
      const url = new URL(rawUrl, location.href);
      url.hash = "";
      for (const key of [...url.searchParams.keys()]) {
        url.searchParams.set(key, "[REDACTED]");
      }
      return url.toString();
    } catch {
      return "[INVALID URL]";
    }
  };

  const forms = Array.from(document.forms)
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
    });

  const scripts = Array.from(document.scripts)
    .filter((script) => script.src)
    .map((script) => ({
      url: cleanUrl(script.src),
      kind: "script" as const,
      integrity: script.integrity || null,
      crossOrigin: new URL(script.src, location.href).origin !== location.origin
    }));

  const frames = Array.from(document.querySelectorAll("iframe[src]")).map((frame) => {
    const src = (frame as HTMLIFrameElement).src;
    return {
      url: cleanUrl(src),
      kind: "iframe" as const,
      integrity: null,
      crossOrigin: new URL(src, location.href).origin !== location.origin
    };
  });

  const inlineHandlerCount = Array.from(document.querySelectorAll("*")).reduce(
    (total, element) =>
      total + Array.from(element.attributes).filter((attribute) => /^on/i.test(attribute.name)).length,
    0
  );

  return {
    pageUrl: cleanUrl(location.href),
    title: document.title.slice(0, 200),
    forms,
    resources: [...scripts, ...frames].slice(0, MAX_RESOURCES),
    inlineScriptCount: Array.from(document.scripts).filter((script) => !script.src && script.textContent?.trim()).length,
    inlineHandlerCount,
    collectedAt: new Date().toISOString()
  };
}
