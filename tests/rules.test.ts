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

  it("reports cross-origin scripts without SRI", () => {
    const result = analyzeObservation(observation({
      resources: [{
        url: "https://cdn.example/app.js",
        kind: "script",
        integrity: null,
        crossOrigin: true
      }]
    }));
    assert.equal(result[0]?.ruleId, "RESOURCE-001");
  });
});
