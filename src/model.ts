export type Severity = "high" | "medium" | "low" | "info";
export type Confidence = "high" | "medium" | "low";

export interface FormObservation {
  action: string;
  method: string;
  hasPassword: boolean;
  sensitiveFieldCount: number;
  passwordAutocomplete: string | null;
}

export interface ResourceObservation {
  url: string;
  kind: "script" | "iframe";
  integrity: string | null;
  crossOrigin: boolean;
}

export interface PageObservation {
  pageUrl: string;
  title: string;
  forms: FormObservation[];
  resources: ResourceObservation[];
  inlineScriptCount: number;
  inlineHandlerCount: number;
  collectedAt: string;
  /** True when a resource-count, byte, or time budget cut collection short. */
  budgetExceeded: boolean;
}

export interface Finding {
  ruleId: string;
  title: string;
  category: "transport" | "forms" | "resources" | "client-code";
  severity: Severity;
  confidence: Confidence;
  status: "observed" | "potential";
  evidence: string;
  impact: string;
  recommendation: string;
  verification: string;
}

export type CoverageStatus = "completed" | "not-tested" | "unavailable" | "inconclusive";

export interface CoverageItem {
  id: "dom" | "response-headers" | "network" | "cross-origin-frames" | "server-behavior";
  label: string;
  status: CoverageStatus;
  detail: string;
}

export interface HeaderObservation {
  url: string;
  statusCode: number;
  headers: Record<string, string>;
}

export interface ScanResult {
  observation: PageObservation;
  findings: Finding[];
  coverage: CoverageItem[];
  headerObservation?: HeaderObservation;
}

export type ScanMessage =
  | { type: "START_SCAN"; tabId: number }
  | { type: "START_DEEP_SCAN"; tabId: number }
  | { type: "SCAN_COMPLETE"; scanId: string; result: ScanResult }
  | { type: "SCAN_FAILED"; scanId: string; error: string };
