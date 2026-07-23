import "./styles.css";
import type { Finding, ScanMessage, ScanResult, Severity } from "./model";
import { originPatternForPage, requireOriginPermission } from "./origin-permission";

const scanButton = requiredButton("scan-button");
const rescanButton = requiredButton("rescan-button");
const retryButton = requiredButton("retry-button");
const exportJsonButton = requiredButton("export-json-button");
const exportMarkdownButton = requiredButton("export-markdown-button");
const deepScanButton = requiredButton("deep-scan-button");
const intro = requiredElement("intro");
const progress = requiredElement("progress");
const results = requiredElement("results");
const error = requiredElement("error");
const filters = requiredElement("filters");

scanButton.addEventListener("click", () => void startScan());
rescanButton.addEventListener("click", () => void startScan());
retryButton.addEventListener("click", () => void startScan());
exportJsonButton.addEventListener("click", () => exportResult("json"));
exportMarkdownButton.addEventListener("click", () => exportResult("markdown"));
deepScanButton.addEventListener("click", () => void startDeepScan());

let currentResult: ScanResult | null = null;
let currentFindings: Finding[] = [];
for (const checkbox of filters.querySelectorAll("input[type=checkbox]")) {
  checkbox.addEventListener("change", () => renderFilteredFindings());
}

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

async function startDeepScan(): Promise<void> {
  if (!currentResult) return;
  try {
    const originPattern = originPatternForPage(currentResult.observation.pageUrl);
    const granted = await chrome.permissions.request({ origins: [originPattern] });
    requireOriginPermission(granted, "denied");

    showOnly(progress);
    const tabId = await getScanTargetTabId();
    const response = await chrome.runtime.sendMessage<ScanMessage, ScanMessage>({
      type: "START_DEEP_SCAN",
      tabId
    });
    if (response.type === "SCAN_FAILED") throw new Error(response.error);
    if (response.type !== "SCAN_COMPLETE") throw new Error("The deeper scan returned an unexpected response.");
    renderResult(response.result);
    showOnly(results);
  } catch (cause) {
    showError(cause instanceof Error ? cause.message : "The deeper scan could not be completed.");
  }
}

type StoredScanState =
  | { status: "scanning"; tabId: number; scanId: string }
  | { status: "complete"; tabId: number; scanId: string; result: ScanResult }
  | { status: "error"; tabId: number; scanId: string; error: string };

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
  requiredElement("page-url").textContent = observation.pageUrl;
  requiredElement("budget-notice").hidden = !observation.budgetExceeded;
  renderCounts(findings);
  renderCoverage(result);
  currentResult = result;
  currentFindings = findings;
  filters.hidden = findings.length === 0;
  renderFilteredFindings();
}

function exportResult(format: "json" | "markdown"): void {
  if (!currentResult) return;
  const stamp = currentResult.observation.collectedAt.replace(/[:.]/g, "-");
  const content = format === "json" ? toExportJson(currentResult) : toExportMarkdown(currentResult);
  const mimeType = format === "json" ? "application/json" : "text/markdown";
  const extension = format === "json" ? "json" : "md";
  downloadTextFile(`pagesentry-scan-${stamp}.${extension}`, mimeType, content);
}

function toExportJson(result: ScanResult): string {
  return JSON.stringify({ schemaVersion: 1, ...result }, null, 2);
}

function toExportMarkdown(result: ScanResult): string {
  const { observation, findings } = result;
  const lines = [
    "# PageSentry scan",
    "",
    `- **Page:** ${observation.pageUrl}`,
    `- **Collected at:** ${observation.collectedAt}`,
    `- **Findings:** ${findings.length}`,
    ...(observation.budgetExceeded
      ? ["- **Note:** collection stopped early on a resource, size, or time budget. Some findings may be incomplete."]
      : []),
    ""
  ];

  lines.push("## Coverage", "");
  for (const item of result.coverage ?? []) {
    lines.push(`- **${item.label}: ${item.status}.** ${item.detail}`);
  }
  lines.push("");

  if (findings.length === 0) {
    lines.push(
      "No findings were produced by the checks completed for this page. This is not proof that the page is secure."
    );
    return lines.join("\n");
  }

  for (const item of findings) {
    lines.push(
      `## ${item.title}`,
      "",
      `- **Rule:** ${item.ruleId}`,
      `- **Category:** ${item.category}`,
      `- **Severity:** ${item.severity}`,
      `- **Confidence:** ${item.confidence}`,
      `- **Status:** ${item.status}`,
      "",
      `**Evidence:** ${item.evidence}`,
      "",
      `**Why it matters:** ${item.impact}`,
      "",
      `**Recommended action:** ${item.recommendation}`,
      "",
      `**Verify:** ${item.verification}`,
      ""
    );
  }

  return lines.join("\n");
}

function renderCoverage(result: ScanResult): void {
  const list = requiredElement("coverage-list");
  list.replaceChildren();
  for (const item of result.coverage ?? []) {
    const row = document.createElement("li");
    row.append(
      textElement("strong", `${item.label}: ${item.status}. `),
      document.createTextNode(item.detail)
    );
    list.append(row);
  }
}

function downloadTextFile(filename: string, mimeType: string, content: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function checkedValues(name: string): Set<string> {
  const values = new Set<string>();
  for (const checkbox of filters.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)) {
    if (checkbox.checked) values.add(checkbox.value);
  }
  return values;
}

function renderFilteredFindings(): void {
  const severities = checkedValues("severity");
  const confidences = checkedValues("confidence");
  const categories = checkedValues("category");
  const filtered = currentFindings.filter(
    (item) => severities.has(item.severity) && confidences.has(item.confidence) && categories.has(item.category)
  );

  requiredElement("result-heading").textContent =
    currentFindings.length === 0
      ? "No findings produced"
      : `${currentFindings.length} finding${currentFindings.length === 1 ? "" : "s"}`;

  requiredElement("filter-status").textContent =
    currentFindings.length === 0
      ? ""
      : `Showing ${filtered.length} of ${currentFindings.length} finding${currentFindings.length === 1 ? "" : "s"} matching the selected filters.`;

  const container = requiredElement("findings");
  container.replaceChildren();

  if (currentFindings.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent =
      "No findings were produced by the checks completed for this page. This is not proof that the page is secure.";
    container.append(empty);
    return;
  }

  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No findings match the selected filters.";
    container.append(empty);
    return;
  }

  for (const item of filtered) {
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
