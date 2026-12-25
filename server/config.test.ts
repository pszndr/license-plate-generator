import path from "node:path";

import { describe, expect, it } from "vitest";

import { readConfig } from "./config.ts";

describe("readConfig", () => {
  const read = (env: Record<string, string>) =>
    readConfig(env, "/default.json");

  it("uses the defaults when nothing is set", () => {
    expect(read({})).toEqual({ port: 2000, settingsFile: "/default.json" });
    expect(read({ PORT: "", SETTINGS_FILE: "" })).toEqual(read({}));
  });

  it("reads PORT, with SERVER_PORT taking precedence", () => {
    expect(read({ PORT: "3000" }).port).toBe(3000);
    expect(read({ PORT: "3000", SERVER_PORT: "4000" }).port).toBe(4000);
  });

  it.each(["abc", "-1", "1.5", "65536", " "])("rejects the port %j", port => {
    expect(() => read({ PORT: port })).toThrow("Invalid port");
  });

  it("resolves SETTINGS_FILE against the working directory", () => {
    expect(read({ SETTINGS_FILE: "x/s.json" }).settingsFile).toBe(
      path.resolve("x/s.json")
    );
  });
});
