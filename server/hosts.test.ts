import { hostname } from "node:os";

import { describe, expect, it } from "vitest";

import { isAllowedHost } from "./hosts.ts";

describe("isAllowedHost", () => {
  it.each([
    "localhost:2000",
    "app.localhost",
    "127.0.0.1",
    "192.168.0.10:2000",
    "[::1]:2000",
    "raspberrypi:2000",
    "raspberrypi.local",
    "nas.home.arpa",
    hostname()
  ])("allows %s", host => {
    expect(isAllowedHost(host, [])).toBe(true);
  });

  it.each(["evil.example.com", "localhost.evil.com", "evil.com.", "a b"])(
    "rejects %s",
    host => {
      expect(isAllowedHost(host, [])).toBe(false);
    }
  );

  it("allows configured names regardless of case and port", () => {
    expect(
      isAllowedHost("Plates.Example.com:443", ["plates.example.com"])
    ).toBe(true);
  });

  it("allows a request without a Host header, which no browser sends", () => {
    expect(isAllowedHost(undefined, [])).toBe(true);
  });
});
