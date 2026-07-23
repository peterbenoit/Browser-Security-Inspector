import { collectPageObservation } from "./collector";
import type { PageObservation, ScanMessage } from "./model";
import { analyzeObservation } from "./rules";
import { validateObservation } from "./validate";

// The current scan generation per tab. A scanId is only "live" while it is the
// value stored here; navigation or a newer scan replaces/removes it, and any
// in-flight work for a superseded scanId must not write to scanState.
const currentScanByTab = new Map<number, string>();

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
    if (message.type !== "START_SCAN") return false;

    void beginScan(message.tabId).then(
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
  currentScanByTab.delete(details.tabId);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  currentScanByTab.delete(tabId);
});

async function beginScan(tabId: number): Promise<{ scanId: string; result: { observation: PageObservation; findings: ReturnType<typeof analyzeObservation> } }> {
  const scanId = crypto.randomUUID();
  currentScanByTab.set(tabId, scanId);

  await setScanStateIfCurrent(tabId, scanId, { status: "scanning", tabId, scanId });

  try {
    const observation = await runScan(tabId, scanId);
    const result = { observation, findings: analyzeObservation(observation) };
    await setScanStateIfCurrent(tabId, scanId, { status: "complete", tabId, scanId, result });
    return { scanId, result };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "The page could not be inspected.";
    await setScanStateIfCurrent(tabId, scanId, { status: "error", tabId, scanId, error: message });
    throw error;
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
