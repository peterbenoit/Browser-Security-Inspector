import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createHeaderObservation } from "../src/header-observation.ts";

describe("main-document header observation", () => {
  it("retains Vercel security headers from a completed response", () => {
    const observation = createHeaderObservation("https://example.test/", 200, [
      { name: "Content-Security-Policy", value: "default-src 'self'; frame-ancestors 'none'" },
      { name: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
      { name: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { name: "X-Content-Type-Options", value: "nosniff" },
      { name: "X-Frame-Options", value: "DENY" },
      { name: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
    ]);

    assert.equal(
      observation.headers["strict-transport-security"],
      "max-age=63072000; includeSubDomains; preload"
    );
    assert.equal(observation.headers["x-content-type-options"], "nosniff");
  });

  it("drops cookies and unrelated response metadata", () => {
    const observation = createHeaderObservation("https://example.test/", 200, [
      { name: "Set-Cookie", value: "session=secret" },
      { name: "Server", value: "example" },
      { name: "Strict-Transport-Security", value: "max-age=31536000" }
    ]);

    assert.deepEqual(observation.headers, {
      "strict-transport-security": "max-age=31536000"
    });
  });

  it("bounds hostile header values", () => {
    const observation = createHeaderObservation("https://example.test/", 200, [
      { name: "Content-Security-Policy", value: "x".repeat(20_000) }
    ]);
    assert.equal(observation.headers["content-security-policy"]?.length, 8_192);
  });
});
