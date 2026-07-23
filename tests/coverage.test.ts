import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deepScanCoverage, quickScanCoverage } from "../src/coverage.ts";

describe("scan coverage", () => {
  it("marks response headers not tested in a quick scan", () => {
    const headers = quickScanCoverage().find(({ id }) => id === "response-headers");
    assert.equal(headers?.status, "not-tested");
  });

  it("marks captured response headers completed", () => {
    const headers = deepScanCoverage("completed").find(({ id }) => id === "response-headers");
    assert.equal(headers?.status, "completed");
  });

  it("marks a partial reload capture inconclusive without claiming completion", () => {
    const headers = deepScanCoverage("inconclusive").find(({ id }) => id === "response-headers");
    assert.equal(headers?.status, "inconclusive");
  });

  it("keeps unavailable capabilities explicit after deeper evidence", () => {
    const coverage = deepScanCoverage("completed");
    assert.equal(coverage.find(({ id }) => id === "cross-origin-frames")?.status, "unavailable");
    assert.equal(coverage.find(({ id }) => id === "server-behavior")?.status, "unavailable");
  });
});
