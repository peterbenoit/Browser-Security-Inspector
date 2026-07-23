/**
 * Pure credential-like text redaction, kept separate from collector.ts purely so it can
 * be unit tested. collector.ts must duplicate this logic inline: chrome.scripting.executeScript
 * serializes collectPageObservation via toString(), so it cannot reference this import at
 * runtime in the injected page context. Keep the two copies in sync.
 */
export function redactCredentialLikeText(text: string): string {
  return text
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
}
