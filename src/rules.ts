import type { Finding, PageObservation } from "./model";

function finding(value: Finding): Finding {
  return value;
}

export function analyzeObservation(observation: PageObservation): Finding[] {
  const findings: Finding[] = [];
  const pageUrl = new URL(observation.pageUrl);

  if (pageUrl.protocol === "http:") {
    findings.push(finding({
      ruleId: "TRANSPORT-001",
      title: "Page delivered over HTTP",
      category: "transport",
      severity: "high",
      confidence: "high",
      status: "observed",
      evidence: `The page scheme is ${pageUrl.protocol}`,
      impact: "Page content and user interactions may be exposed or modified in transit.",
      recommendation: "Serve the page over HTTPS and redirect HTTP requests.",
      verification: "Confirm the final navigation and deployment configuration."
    }));
  }

  observation.forms.forEach((form, index) => {
    const action = new URL(form.action);
    if (form.hasPassword && action.protocol === "http:") {
      findings.push(finding({
        ruleId: "FORM-001",
        title: "Password form submits over HTTP",
        category: "forms",
        severity: "high",
        confidence: "high",
        status: "observed",
        evidence: `Form ${index + 1} submits to ${form.action}`,
        impact: "Credentials may be exposed in transit.",
        recommendation: "Submit credentials only to an HTTPS endpoint.",
        verification: "Inspect the final form request and server redirects."
      }));
    }

    if (form.sensitiveFieldCount > 0 && form.method === "GET") {
      findings.push(finding({
        ruleId: "FORM-002",
        title: "Sensitive-looking form uses GET",
        category: "forms",
        severity: "medium",
        confidence: "medium",
        status: "potential",
        evidence: `Form ${index + 1} uses GET and contains ${form.sensitiveFieldCount} sensitive-looking field(s).`,
        impact: "Submitted values can appear in URLs, history, logs, and referrer data.",
        recommendation: "Use POST when the form handles sensitive values and avoid placing secrets in URLs.",
        verification: "Review the form purpose and its actual network request."
      }));
    }

    if (form.hasPassword && !["current-password", "new-password"].includes(form.passwordAutocomplete ?? "")) {
      findings.push(finding({
        ruleId: "FORM-003",
        title: "Password field lacks an explicit autocomplete purpose",
        category: "forms",
        severity: "low",
        confidence: "high",
        status: "observed",
        evidence: `Form ${index + 1} has autocomplete="${form.passwordAutocomplete ?? ""}".`,
        impact: "Password managers may provide a less reliable or less secure user experience.",
        recommendation: "Use autocomplete=\"current-password\" or \"new-password\" as appropriate.",
        verification: "Confirm the field's authentication purpose."
      }));
    }
  });

  observation.resources
    .filter((resource) => resource.kind === "script" && resource.crossOrigin && !resource.integrity)
    .forEach((resource) => {
      findings.push(finding({
        ruleId: "RESOURCE-001",
        title: "Cross-origin script lacks Subresource Integrity",
        category: "resources",
        severity: "low",
        confidence: "high",
        status: "observed",
        evidence: resource.url,
        impact: "Unexpected changes at the script host could alter code executed by this page.",
        recommendation: "Pin stable third-party scripts with an integrity hash when the hosting model supports it.",
        verification: "Confirm whether the resource is intentionally dynamic and review its supply-chain controls."
      }));
    });

  if (observation.inlineHandlerCount > 0) {
    findings.push(finding({
      ruleId: "CLIENT-001",
      title: "Inline event handlers are present",
      category: "client-code",
      severity: "info",
      confidence: "high",
      status: "observed",
      evidence: `${observation.inlineHandlerCount} inline event handler attribute(s) observed.`,
      impact: "Inline handlers can make a strict Content Security Policy harder to adopt.",
      recommendation: "Prefer addEventListener and external scripts where practical.",
      verification: "Review handlers and the page's effective CSP."
    }));
  }

  return findings;
}
