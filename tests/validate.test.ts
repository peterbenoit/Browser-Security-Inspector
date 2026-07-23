import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateObservation } from "../src/validate.ts";

function validObservation(): unknown {
  return {
    pageUrl: "https://example.test/",
    title: "Test page",
    forms: [
      {
        action: "https://example.test/login",
        method: "POST",
        hasPassword: true,
        sensitiveFieldCount: 1,
        passwordAutocomplete: "current-password"
      }
    ],
    resources: [
      {
        url: "https://cdn.example/app.js",
        kind: "script",
        integrity: null,
        crossOrigin: true
      }
    ],
    inlineScriptCount: 0,
    inlineHandlerCount: 0,
    collectedAt: "2026-07-23T00:00:00.000Z",
    budgetExceeded: false
  };
}

describe("validateObservation", () => {
  it("accepts a well-formed observation", () => {
    assert.doesNotThrow(() => validateObservation(validObservation()));
  });

  it("rejects a non-object", () => {
    assert.throws(() => validateObservation(null), /expected an object/);
    assert.throws(() => validateObservation("hostile string"), /expected an object/);
    assert.throws(() => validateObservation(["array"]), /expected an object/);
  });

  it("rejects a page whose collector overrode pageUrl with a non-string", () => {
    const value = { ...validObservation(), pageUrl: { toString: () => "https://evil.test/" } };
    assert.throws(() => validateObservation(value), /observation\.pageUrl/);
  });

  it("rejects an unparseable pageUrl", () => {
    const value = { ...validObservation(), pageUrl: "not a url" };
    assert.throws(() => validateObservation(value));
  });

  it("rejects a non-array forms field", () => {
    const value = { ...validObservation(), forms: { length: 0 } };
    assert.throws(() => validateObservation(value), /observation\.forms/);
  });

  it("rejects a form with the wrong field types", () => {
    const value = validObservation() as { forms: unknown[] };
    value.forms = [{ ...(value.forms[0] as object), hasPassword: "true" }];
    assert.throws(() => validateObservation(value), /observation\.forms\[0\]\.hasPassword/);
  });

  it("rejects a resource with an invalid kind", () => {
    const value = validObservation() as { resources: unknown[] };
    value.resources = [{ ...(value.resources[0] as object), kind: "video" }];
    assert.throws(() => validateObservation(value), /observation\.resources\[0\]\.kind/);
  });

  it("rejects a negative or fractional count", () => {
    assert.throws(() => validateObservation({ ...validObservation(), inlineHandlerCount: -1 }));
    assert.throws(() => validateObservation({ ...validObservation(), inlineScriptCount: 1.5 }));
  });

  it("rejects prototype-polluting shapes without throwing an unrelated error", () => {
    const value = JSON.parse(
      '{"pageUrl":"https://example.test/","title":"t","forms":[],"resources":[],"inlineScriptCount":0,"inlineHandlerCount":0,"collectedAt":"now","budgetExceeded":false,"__proto__":{"polluted":true}}'
    );
    assert.doesNotThrow(() => validateObservation(value));
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
  });
});
