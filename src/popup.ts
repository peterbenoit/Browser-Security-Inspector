import "./styles.css";
import type { Finding, ScanMessage, ScanResult, Severity } from "./model";

const scanButton = requiredButton("scan-button");
const rescanButton = requiredButton("rescan-button");
const retryButton = requiredButton("retry-button");
const intro = requiredElement("intro");
const progress = requiredElement("progress");
const results = requiredElement("results");
const error = requiredElement("error");

scanButton.addEventListener("click", () => void startScan());
rescanButton.addEventListener("click", () => void startScan());
retryButton.addEventListener("click", () => void startScan());

void restoreScanState();
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "session" || !changes.scanState?.newValue) return;
  applyScanState(changes.scanState.newValue as StoredScanState);
});

async function startScan(): Promise<void> {
  showOnly(progress);
  try {
    const tabId = await getScanTargetTabId();

    const response = await chrome.runtime.sendMessage<ScanMessage, ScanMessage>({
      type: "START_SCAN",
      tabId
    });
    if (response.type === "SCAN_FAILED") throw new Error(response.error);
    if (response.type !== "SCAN_COMPLETE") throw new Error("The scan returned an unexpected response.");
    renderResult(response.result);
    showOnly(results);
  } catch (cause) {
    showError(cause instanceof Error ? cause.message : "The page could not be inspected.");
  }
}

type StoredScanState =
  | { status: "scanning"; tabId: number }
  | { status: "complete"; tabId: number; result: ScanResult }
  | { status: "error"; tabId: number; error: string };

async function restoreScanState(): Promise<void> {
  const stored = await chrome.storage.session.get("scanState");
  if (stored.scanState) applyScanState(stored.scanState as StoredScanState);
}

function applyScanState(state: StoredScanState): void {
  if (state.status === "scanning") {
    showOnly(progress);
    return;
  }
  if (state.status === "error") {
    showError(state.error);
    return;
  }
  renderResult(state.result);
  showOnly(results);
}

function showError(message: string): void {
  requiredElement("error-message").textContent = message;
  showOnly(error);
}

async function getScanTargetTabId(): Promise<number> {
  const stored = await chrome.storage.session.get("scanTarget");
  const target = stored.scanTarget as { tabId?: unknown } | undefined;
  if (typeof target?.tabId === "number") return target.tabId;

  // The side panel can be opened without ever firing chrome.action.onClicked
  // (the toolbar's side-panel picker, or a panel left open from a prior tab),
  // so scanTarget may legitimately be empty. Fall back to whatever tab is
  // currently active in this window.
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (typeof activeTab?.id === "number") return activeTab.id;

  throw new Error(
    "PageSentry couldn't find a page to scan. Switch to the tab you want to inspect, then try again."
  );
}

function renderResult(result: ScanResult): void {
  const { findings, observation } = result;
  requiredElement("result-heading").textContent =
    findings.length === 0 ? "No findings produced" : `${findings.length} finding${findings.length === 1 ? "" : "s"}`;
  requiredElement("page-url").textContent = observation.pageUrl;
  renderCounts(findings);

  const container = requiredElement("findings");
  container.replaceChildren();
  if (findings.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent =
      "No findings were produced by the checks completed for this page. This is not proof that the page is secure.";
    container.append(empty);
    return;
  }

  for (const item of findings) {
    const card = document.createElement("article");
    card.className = `finding severity-${item.severity}`;
    card.append(
      textElement("span", item.severity, "severity"),
      textElement("h3", item.title),
      textElement("p", item.evidence, "evidence"),
      detail("Why it matters", item.impact),
      detail("Recommended action", item.recommendation),
      detail("Verify", item.verification),
      textElement("p", `${item.ruleId} · ${item.confidence} confidence`, "meta")
    );
    container.append(card);
  }
}

function renderCounts(findings: Finding[]): void {
  const container = requiredElement("counts");
  container.replaceChildren();
  for (const severity of ["high", "medium", "low", "info"] as Severity[]) {
    const count = findings.filter((item) => item.severity === severity).length;
    const item = document.createElement("div");
    item.className = `count severity-${severity}`;
    item.append(textElement("strong", String(count)), textElement("span", severity));
    container.append(item);
  }
}

function detail(label: string, value: string): HTMLDivElement {
  const wrapper = document.createElement("div");
  wrapper.className = "detail";
  wrapper.append(textElement("strong", label), textElement("p", value));
  return wrapper;
}

function textElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text: string,
  className?: string
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function showOnly(visible: HTMLElement): void {
  for (const section of [intro, progress, results, error]) section.hidden = section !== visible;
}

function requiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing UI element: ${id}`);
  return element;
}

function requiredButton(id: string): HTMLButtonElement {
  const element = requiredElement(id);
  if (!(element instanceof HTMLButtonElement)) throw new Error(`Expected button: ${id}`);
  return element;
}
