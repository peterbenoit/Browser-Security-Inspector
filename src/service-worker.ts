import { collectPageObservation } from "./collector";
import type { PageObservation, ScanMessage } from "./model";
import { analyzeObservation } from "./rules";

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
    },
    scanState: { status: "scanning", tabId: tab.id }
  });
  void chrome.sidePanel.open({ tabId: tab.id });
  void executeAndStoreScan(tab.id).catch(() => undefined);
});

chrome.runtime.onMessage.addListener(
  (message: ScanMessage, _sender, sendResponse: (response: ScanMessage) => void) => {
    if (message.type !== "START_SCAN") return false;

    void chrome.storage.session.set({
      scanState: { status: "scanning", tabId: message.tabId }
    });
    void executeAndStoreScan(message.tabId)
      .then((result) => {
        sendResponse({
          type: "SCAN_COMPLETE",
          result
        });
      })
      .catch((error: unknown) => {
        sendResponse({
          type: "SCAN_FAILED",
          error: error instanceof Error ? error.message : "The page could not be inspected."
        });
      });

    return true;
  }
);

async function executeAndStoreScan(tabId: number) {
  try {
    const observation = await runScan(tabId);
    const result = { observation, findings: analyzeObservation(observation) };
    await chrome.storage.session.set({
      scanState: { status: "complete", tabId, result }
    });
    return result;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "The page could not be inspected.";
    await chrome.storage.session.set({
      scanState: { status: "error", tabId, error: message }
    });
    throw error;
  }
}

async function runScan(tabId: number): Promise<PageObservation> {
  const results = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [0] },
    func: collectPageObservation
  });
  const observation = results[0]?.result;
  if (!observation) throw new Error("No page observation was returned.");
  return observation;
}
