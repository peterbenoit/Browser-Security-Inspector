import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PageObservation } from "../src/model.ts";
import { analyzeObservation } from "../src/rules.ts";

function observation(overrides: Partial<PageObservation> = {}): PageObservation {
  return {
    pageUrl: "https://example.test/",
    title: "Test page",
    forms: [],
    resources: [],
    inlineScriptCount: 0,
    inlineHandlerCount: 0,
    collectedAt: "2026-07-23T00:00:00.000Z",
    budgetExceeded: false,
    ...overrides
  };
}

describe("analyzeObservation", () => {
  it("returns no findings for a quiet HTTPS page", () => {
    assert.deepEqual(analyzeObservation(observation()), []);
  });

  it("reports HTTP pages with direct evidence", () => {
    const result = analyzeObservation(observation({ pageUrl: "http://example.test/" }));
    assert.equal(result[0]?.ruleId, "TRANSPORT-001");
    assert.equal(result[0]?.confidence, "high");
  });

  it("reports insecure password submission and missing autocomplete", () => {
    const result = analyzeObservation(observation({
      forms: [{
        action: "http://example.test/login",
        method: "POST",
        hasPassword: true,
        sensitiveFieldCount: 1,
        passwordAutocomplete: null
      }]
    }));
    assert.deepEqual(result.map(({ ruleId }) => ruleId), ["FORM-001", "FORM-003"]);
  });

  it("groups cross-origin scripts without SRI into one informational finding", () => {
    const result = analyzeObservation(observation({
      resources: [
        { url: "https://cdn.example/app.js", kind: "script", integrity: null, crossOrigin: true },
        { url: "https://cdn.example/vendor.js", kind: "script", integrity: null, crossOrigin: true },
        { url: "https://tags.example/loader.js", kind: "script", integrity: null, crossOrigin: true }
      ]
    }));
    assert.equal(result[0]?.ruleId, "RESOURCE-001");
    assert.equal(result[0]?.severity, "info");
    assert.match(result[0]?.evidence ?? "", /3 script\(s\) across 2 origin\(s\)/);
    assert.equal(result.filter(({ ruleId }) => ruleId === "RESOURCE-001").length, 1);
  });

  it("does not report SRI for same-origin or integrity-pinned scripts", () => {
    const result = analyzeObservation(observation({
      resources: [
        { url: "https://example.test/app.js", kind: "script", integrity: null, crossOrigin: false },
        { url: "https://cdn.example/app.js", kind: "script", integrity: "sha384-test", crossOrigin: true }
      ]
    }));
    assert.equal(result.some(({ ruleId }) => ruleId === "RESOURCE-001"), false);
  });

  it("reports missing main-document security headers", () => {
    const result = analyzeObservation(observation(), {
      url: "https://example.test/",
      statusCode: 200,
      headers: {}
    });
    assert.deepEqual(
      result.map(({ ruleId }) => ruleId),
      ["HEADER-001", "HEADER-003", "HEADER-004", "HEADER-005", "HEADER-006"]
    );
  });

  it("accepts a restrictive header baseline without header findings", () => {
    const result = analyzeObservation(observation(), {
      url: "https://example.test/",
      statusCode: 200,
      headers: {
        "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
        "strict-transport-security": "max-age=31536000",
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin"
      }
    });
    assert.equal(result.some(({ ruleId }) => ruleId.startsWith("HEADER-")), false);
  });

  it("does not confuse a wildcard outside script-src with broad script execution", () => {
    const result = analyzeObservation(observation(), {
      url: "https://example.test/",
      statusCode: 200,
      headers: {
        "content-security-policy": "default-src 'self'; img-src *; script-src 'self'; frame-ancestors 'none'",
        "strict-transport-security": "max-age=31536000",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer"
      }
    });
    assert.equal(result.some(({ ruleId }) => ruleId === "HEADER-002"), false);
  });
});
