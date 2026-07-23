import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { originPatternForPage, requireOriginPermission } from "../src/origin-permission.ts";

describe("optional origin permission", () => {
  it("limits the request to the current HTTP(S) origin", () => {
    assert.equal(originPatternForPage("https://example.test/path?q=secret"), "https://example.test/*");
    assert.equal(originPatternForPage("http://localhost:8080/path"), "http://localhost:8080/*");
  });

  it("rejects unsupported page schemes", () => {
    assert.throws(() => originPatternForPage("chrome://extensions"), /only for HTTP and HTTPS/);
  });

  it("handles denied access without claiming header coverage", () => {
    assert.throws(() => requireOriginPermission(false, "denied"), /declined/);
  });

  it("handles access revoked between the prompt and capture", () => {
    assert.throws(() => requireOriginPermission(false, "revoked"), /no longer available/);
  });
});
