import { collectPageObservation } from "./collector";
import { deepScanCoverage, quickScanCoverage } from "./coverage";
import type { HeaderObservation, PageObservation, ScanMessage, ScanResult } from "./model";
import { originPatternForPage, requireOriginPermission } from "./origin-permission";
import { analyzeObservation } from "./rules";
import { validateObservation } from "./validate";

// The current scan generation per tab. A scanId is only "live" while it is the
// value stored here; navigation or a newer scan replaces/removes it, and any
// in-flight work for a superseded scanId must not write to scanState.
const currentScanByTab = new Map<number, string>();
const expectedReloadByTab = new Set<number>();

chrome.action.onClicked.addListener((tab) => {
  if (typeof tab.id !== "number") return;

  // Capture the exact tab that received the activeTab grant. A side panel is an
  // extension surface, so asking it to rediscover the active tab can lose the
  // user-gesture context that authorized this scan.
  void chrome.storage.session.set({
    scanTarget: {
      tabId: tab.id,
      windowId: tab.windowId,
      grantedAt: Date.now()
    }
  });
  void chrome.sidePanel.open({ tabId: tab.id });
  void beginScan(tab.id).catch(() => undefined);
});

chrome.runtime.onMessage.addListener(
  (message: ScanMessage, _sender, sendResponse: (response: ScanMessage) => void) => {
    if (message.type !== "START_SCAN" && message.type !== "START_DEEP_SCAN") return false;

    const scan = message.type === "START_DEEP_SCAN" ? beginDeepScan(message.tabId) : beginScan(message.tabId);
    void scan.then(
      ({ scanId, result }) => sendResponse({ type: "SCAN_COMPLETE", scanId, result }),
      (error: unknown) => {
        const scanId = currentScanByTab.get(message.tabId) ?? "unknown";
        sendResponse({
          type: "SCAN_FAILED",
          scanId,
          error: error instanceof Error ? error.message : "The page could not be inspected."
        });
      }
    );

    return true;
  }
);

// A same-document navigation (history API) doesn't invalidate a scan; a real
// top-level navigation replaces the document the scan was reasoning about.
chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0) return;
  if (expectedReloadByTab.has(details.tabId)) return;
  currentScanByTab.delete(details.tabId);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  currentScanByTab.delete(tabId);
});

async function beginScan(tabId: number): Promise<{ scanId: string; result: ScanResult }> {
  const scanId = crypto.randomUUID();
  currentScanByTab.set(tabId, scanId);

  await setScanStateIfCurrent(tabId, scanId, { status: "scanning", tabId, scanId });

  try {
    const observation = await runScan(tabId, scanId);
    const result = {
      observation,
      findings: analyzeObservation(observation),
      coverage: quickScanCoverage()
    };
    await setScanStateIfCurrent(tabId, scanId, { status: "complete", tabId, scanId, result });
    return { scanId, result };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "The page could not be inspected.";
    await setScanStateIfCurrent(tabId, scanId, { status: "error", tabId, scanId, error: message });
    throw error;
  }
}

async function beginDeepScan(tabId: number): Promise<{ scanId: string; result: ScanResult }> {
  const scanId = crypto.randomUUID();
  currentScanByTab.set(tabId, scanId);
  await setScanStateIfCurrent(tabId, scanId, { status: "scanning", tabId, scanId });

  let originPattern: string | null = null;
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url) throw new Error("The page URL is unavailable.");
    const pageUrl = new URL(tab.url);
    if (pageUrl.protocol !== "http:" && pageUrl.protocol !== "https:") {
      throw new Error("Deeper evidence is available only for HTTP and HTTPS pages.");
    }
    originPattern = originPatternForPage(tab.url);
    const allowed = await chrome.permissions.contains({ origins: [originPattern] });
    requireOriginPermission(allowed, "revoked");

    expectedReloadByTab.add(tabId);
    const headerObservation = await reloadAndCaptureHeaders(tabId, pageUrl.origin);
    const observation = await runScan(tabId, scanId);
    const result = {
      observation,
      headerObservation,
      findings: analyzeObservation(observation, headerObservation),
      coverage: deepScanCoverage("completed")
    };
    await setScanStateIfCurrent(tabId, scanId, { status: "complete", tabId, scanId, result });
    return { scanId, result };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "The deeper scan could not be completed.";
    await setScanStateIfCurrent(tabId, scanId, { status: "error", tabId, scanId, error: message });
    throw error;
  } finally {
    expectedReloadByTab.delete(tabId);
    if (originPattern) await chrome.permissions.remove({ origins: [originPattern] });
  }
}

async function setScanStateIfCurrent(tabId: number, scanId: string, scanState: unknown): Promise<void> {
  if (currentScanByTab.get(tabId) !== scanId) return;
  await chrome.storage.session.set({ scanState });
}

async function runScan(tabId: number, scanId: string): Promise<PageObservation> {
  const results = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [0] },
    func: collectPageObservation
  });

  if (currentScanByTab.get(tabId) !== scanId) {
    throw new Error("The page navigated before the scan finished.");
  }

  const observation = results[0]?.result;
  if (!observation) throw new Error("No page observation was returned.");
  return validateObservation(observation);
}

function reloadAndCaptureHeaders(tabId: number, expectedOrigin: string): Promise<HeaderObservation> {
  return new Promise((resolve, reject) => {
    let captured: HeaderObservation | null = null;
    let loaded = false;
    const timeout = setTimeout(() => finish(new Error("Timed out while waiting for the reloaded page.")), 15_000);

    const onHeaders = (
      details: chrome.webRequest.OnHeadersReceivedDetails
    ): chrome.webRequest.BlockingResponse | undefined => {
      if (details.tabId !== tabId || details.type !== "main_frame") return undefined;
      let responseUrl: URL;
      try {
        responseUrl = new URL(details.url);
      } catch {
        return undefined;
      }
      if (responseUrl.origin !== expectedOrigin) return undefined;

      const allowedHeaders = new Set([
        "content-security-policy",
        "content-security-policy-report-only",
        "strict-transport-security",
        "x-frame-options",
        "x-content-type-options",
        "referrer-policy",
        "permissions-policy"
      ]);
      const headers: Record<string, string> = {};
      for (const header of details.responseHeaders ?? []) {
        const name = header.name.toLowerCase();
        if (!allowedHeaders.has(name) || typeof header.value !== "string") continue;
        const boundedValue = header.value.slice(0, 8_192);
        headers[name] = headers[name] ? `${headers[name]}, ${boundedValue}`.slice(0, 8_192) : boundedValue;
      }
      captured = { url: details.url, statusCode: details.statusCode, headers };
      maybeResolve();
      return undefined;
    };

    const onUpdated = (updatedTabId: number, changeInfo: { status?: string }): void => {
      if (updatedTabId !== tabId || changeInfo.status !== "complete") return;
      loaded = true;
      maybeResolve();
    };

    function maybeResolve(): void {
      if (captured && loaded) finish(null, captured);
    }

    function finish(error: Error | null, result?: HeaderObservation): void {
      clearTimeout(timeout);
      chrome.webRequest.onHeadersReceived.removeListener(onHeaders);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      if (error) reject(error);
      else if (result) resolve(result);
      else reject(new Error("No main-document header observation was captured."));
    }

    chrome.webRequest.onHeadersReceived.addListener(
      onHeaders,
      { urls: [`${expectedOrigin}/*`], types: ["main_frame"] },
      ["responseHeaders"]
    );
    chrome.tabs.onUpdated.addListener(onUpdated);
    void chrome.tabs.reload(tabId);
  });
}
