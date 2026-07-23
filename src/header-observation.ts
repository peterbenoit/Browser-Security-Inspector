import type { HeaderObservation } from "./model";

const ALLOWED_HEADERS = new Set([
  "content-security-policy",
  "content-security-policy-report-only",
  "strict-transport-security",
  "x-frame-options",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy"
]);

export function createHeaderObservation(
  url: string,
  statusCode: number,
  responseHeaders: chrome.webRequest.HttpHeader[] | undefined
): HeaderObservation {
  const headers: Record<string, string> = {};
  for (const header of responseHeaders ?? []) {
    const name = header.name.toLowerCase();
    if (!ALLOWED_HEADERS.has(name) || typeof header.value !== "string") continue;
    const boundedValue = header.value.slice(0, 8_192);
    headers[name] = headers[name] ? `${headers[name]}, ${boundedValue}`.slice(0, 8_192) : boundedValue;
  }
  return { url, statusCode, headers };
}
