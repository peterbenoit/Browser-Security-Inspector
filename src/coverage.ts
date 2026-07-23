import type { CoverageItem } from "./model";

export function quickScanCoverage(): CoverageItem[] {
  return [
    { id: "dom", label: "Top-level DOM", status: "completed", detail: "Forms, scripts, frames, and inline handlers were observed." },
    { id: "response-headers", label: "Response security headers", status: "not-tested", detail: "Run the deeper reload scan to inspect the main document response." },
    { id: "network", label: "Subresource network activity", status: "not-tested", detail: "This version does not capture subresource requests." },
    { id: "cross-origin-frames", label: "Cross-origin frame contents", status: "unavailable", detail: "Frame contents remain outside this scan's origin access." },
    { id: "server-behavior", label: "Server-side behavior", status: "unavailable", detail: "Passive browser evidence cannot test authorization or server-side flaws." }
  ];
}

export function deepScanCoverage(headerStatus: "completed" | "inconclusive"): CoverageItem[] {
  return quickScanCoverage().map((item) => {
    if (item.id === "response-headers") {
      return headerStatus === "completed"
        ? { ...item, status: "completed", detail: "Selected headers from the reloaded main document response were inspected." }
        : { ...item, status: "inconclusive", detail: "The reload completed without a usable main-document header observation." };
    }
    return item;
  });
}
