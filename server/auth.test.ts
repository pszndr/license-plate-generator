import { describe, expect, it } from "vitest";

import { isAuthorized } from "./auth.ts";

describe("isAuthorized", () => {
  it("allows everything when no token is configured", () => {
    expect(isAuthorized(undefined, undefined)).toBe(true);
    expect(isAuthorized(undefined, "Bearer anything")).toBe(true);
    expect(isAuthorized("", undefined)).toBe(true);
    expect(isAuthorized("", "Bearer anything")).toBe(true);
  });

  it("accepts the exact bearer token", () => {
    expect(isAuthorized("s3cret", "Bearer s3cret")).toBe(true);
  });

  it("rejects a wrong token", () => {
    expect(isAuthorized("s3cret", "Bearer wrong")).toBe(false);
  });

  it("rejects a missing or malformed header when a token is configured", () => {
    expect(isAuthorized("s3cret", undefined)).toBe(false);
    expect(isAuthorized("s3cret", "s3cret")).toBe(false);
    expect(isAuthorized("s3cret", "Bearer ")).toBe(false);
    expect(isAuthorized("s3cret", "Basic s3cret")).toBe(false);
  });

  it("rejects a token with a different byte length without throwing", () => {
    expect(isAuthorized("aé", "Bearer ab")).toBe(false);
  });
});
