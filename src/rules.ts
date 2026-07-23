import type { Finding, HeaderObservation, PageObservation } from "./model";

function finding(value: Finding): Finding {
  return value;
}

export function analyzeObservation(observation: PageObservation, headerObservation?: HeaderObservation): Finding[] {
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

  const scriptsWithoutSri = observation.resources
    .filter((resource) => resource.kind === "script" && resource.crossOrigin && !resource.integrity);
  if (scriptsWithoutSri.length > 0) {
    const origins = [...new Set(scriptsWithoutSri.map((resource) => new URL(resource.url).origin))];
    const sample = origins.slice(0, 3).join(", ");
      findings.push(finding({
        ruleId: "RESOURCE-001",
        title: "Cross-origin scripts are not integrity-pinned",
        category: "resources",
        severity: "info",
        confidence: "high",
        status: "observed",
        evidence: `${scriptsWithoutSri.length} script(s) across ${origins.length} origin(s): ${sample}${origins.length > 3 ? ", …" : ""}`,
        impact: "Unexpected changes at the script host could alter code executed by this page.",
        recommendation: "For stable, versioned third-party assets, consider an integrity hash. Dynamic provider scripts may not support SRI.",
        verification: "Confirm whether the resource is intentionally dynamic and review its supply-chain controls."
      }));
  }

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

  if (headerObservation) analyzeHeaders(headerObservation, findings);
  return findings;
}

function analyzeHeaders(observation: HeaderObservation, findings: Finding[]): void {
  const headers = observation.headers;
  const csp = headers["content-security-policy"];
  const cspReportOnly = headers["content-security-policy-report-only"];

  if (!csp) {
    findings.push(finding({
      ruleId: "HEADER-001",
      title: cspReportOnly ? "Content Security Policy is report-only" : "Content Security Policy is absent",
      category: "client-code",
      severity: "medium",
      confidence: "high",
      status: "observed",
      evidence: cspReportOnly ? "Only Content-Security-Policy-Report-Only was observed." : "No Content-Security-Policy header was observed on the main document response.",
      impact: "The browser has no enforced response-header policy limiting where executable content may load from.",
      recommendation: "Deploy an enforced, application-specific Content Security Policy after validating it in report-only mode.",
      verification: "Review all response layers and the effective policy in browser developer tools."
    }));
  } else if (/(?:^|[;\s])script-src[^;]*(?:'unsafe-eval'|\*)/i.test(csp)) {
    findings.push(finding({
      ruleId: "HEADER-002",
      title: "Content Security Policy permits broad script execution",
      category: "client-code",
      severity: "medium",
      confidence: "high",
      status: "observed",
      evidence: "The script-src directive contains unsafe-eval or a wildcard source.",
      impact: "Broad script permissions reduce CSP's ability to limit injected or unexpected code.",
      recommendation: "Remove unsafe-eval and broad script wildcards where application compatibility permits.",
      verification: "Evaluate the complete effective CSP and test changes in report-only mode."
    }));
  }

  const hasFrameAncestors = /(?:^|;)\s*frame-ancestors\s+/i.test(csp ?? "");
  if (!hasFrameAncestors && !headers["x-frame-options"]) {
    findings.push(finding({
      ruleId: "HEADER-003",
      title: "Framing protection is absent",
      category: "transport",
      severity: "low",
      confidence: "high",
      status: "observed",
      evidence: "Neither CSP frame-ancestors nor X-Frame-Options was observed.",
      impact: "Other sites may be able to frame this page, which can enable clickjacking in sensitive interfaces.",
      recommendation: "Set CSP frame-ancestors to the origins allowed to embed this page.",
      verification: "Confirm whether framing is required and inspect the effective response policy."
    }));
  }

  if (headers["x-content-type-options"]?.toLowerCase() !== "nosniff") {
    findings.push(finding({
      ruleId: "HEADER-004",
      title: "MIME sniffing protection is absent",
      category: "transport",
      severity: "low",
      confidence: "high",
      status: "observed",
      evidence: "X-Content-Type-Options: nosniff was not observed.",
      impact: "Some incorrectly typed resources may be interpreted more permissively by a browser.",
      recommendation: "Send X-Content-Type-Options: nosniff on applicable responses.",
      verification: "Confirm the final response header after CDN and proxy processing."
    }));
  }

  if (new URL(observation.url).protocol === "https:" && !headers["strict-transport-security"]) {
    findings.push(finding({
      ruleId: "HEADER-005",
      title: "HSTS is absent",
      category: "transport",
      severity: "low",
      confidence: "high",
      status: "observed",
      evidence: "No Strict-Transport-Security header was observed on the HTTPS response.",
      impact: "First-time visitors may remain exposed to HTTP downgrade attempts before an HTTPS redirect.",
      recommendation: "Enable HSTS with a deployment-appropriate max-age after confirming all required hosts support HTTPS.",
      verification: "Inspect the final HTTPS response and deployment coverage."
    }));
  }

  if (!headers["referrer-policy"]) {
    findings.push(finding({
      ruleId: "HEADER-006",
      title: "Referrer Policy is not explicit",
      category: "transport",
      severity: "info",
      confidence: "high",
      status: "observed",
      evidence: "No Referrer-Policy header was observed.",
      impact: "The browser default applies, which may not match the site's intended disclosure policy.",
      recommendation: "Set an explicit Referrer-Policy appropriate for the application.",
      verification: "Check for an equivalent document policy and observe outgoing referrers."
    }));
  }
}
