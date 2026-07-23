export function originPatternForPage(rawUrl: string): string {
  const pageUrl = new URL(rawUrl);
  if (pageUrl.protocol !== "http:" && pageUrl.protocol !== "https:") {
    throw new Error("Header evidence is available only for HTTP and HTTPS pages.");
  }
  return `${pageUrl.origin}/*`;
}

export function requireOriginPermission(granted: boolean, state: "denied" | "revoked"): void {
  if (granted) return;
  if (state === "denied") {
    throw new Error("Origin access was declined. The existing quick-scan result is unchanged.");
  }
  throw new Error("Origin access is no longer available for the deeper reload.");
}
