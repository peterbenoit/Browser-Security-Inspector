import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { redactCredentialLikeText } from "../src/redact-text.ts";

describe("redactCredentialLikeText", () => {
  it("leaves plain text untouched", () => {
    assert.equal(redactCredentialLikeText("Welcome to the site"), "Welcome to the site");
  });

  it("redacts a JWT-shaped triple", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";
    assert.equal(redactCredentialLikeText(`token=${jwt}`), "token=[REDACTED-JWT]");
  });

  it("redacts a long hex session id", () => {
    const hex = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6";
    assert.equal(redactCredentialLikeText(`sid ${hex} active`), "sid [REDACTED] active");
  });

  it("redacts a mixed-case opaque token but not a kebab-case slug", () => {
    const token = "aZ9kLp3QmT7vX2wRnJ8cYh1bF4dG6sE0";
    assert.equal(redactCredentialLikeText(token), "[REDACTED]");
    assert.equal(
      redactCredentialLikeText("top-10-security-tips-for-web-developers-in-2026"),
      "top-10-security-tips-for-web-developers-in-2026"
    );
  });

  it("redacts an email address", () => {
    assert.equal(redactCredentialLikeText("contact peter@example.test now"), "contact [REDACTED-EMAIL] now");
  });

  it("redacts a value adjacent to a credential keyword regardless of shape", () => {
    assert.equal(redactCredentialLikeText("/reset/AB12"), "/reset/[REDACTED]");
    assert.equal(redactCredentialLikeText("/session/xy"), "/session/[REDACTED]");
  });

  it("does not choke on malicious HTML fragments", () => {
    const input = '<img src=x onerror="alert(1)">';
    assert.equal(redactCredentialLikeText(input), input);
  });
});
