import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  applySettingsUpdate,
  applyWeightsUpdate,
  defaultSettings,
  defaultWeights,
  loadSettings,
  MAX_INTERVAL,
  MAX_WEIGHT,
  saveSettings
} from "./settings.ts";

const ACTIVE = ["AR", "UY"];

describe("applyWeightsUpdate", () => {
  it("merges a partial update over the current weights", () => {
    const result = applyWeightsUpdate(defaultWeights(), { AR: 10 }, ACTIVE);
    expect(result).toEqual({
      ok: true,
      weights: { ...defaultWeights(), AR: 10 }
    });
  });

  it.each([
    ["a non-object body", "AR"],
    ["an array body", [1, 2]],
    ["an unknown format", { ZZ: 10 }],
    ["an inherited property name", { toString: 10 }],
    ["a fractional weight", { AR: 1.5 }],
    ["a negative weight", { AR: -1 }],
    ["a weight above the maximum", { AR: MAX_WEIGHT + 1 }],
    ["a string weight", { AR: "10" }]
  ])("rejects %s", (_label, update) => {
    expect(applyWeightsUpdate(defaultWeights(), update, ACTIVE).ok).toBe(false);
  });

  it("rejects an update that leaves no active format with a weight", () => {
    const result = applyWeightsUpdate(
      defaultWeights(),
      { AR: 0, UY: 0 },
      ACTIVE
    );
    expect(result.ok).toBe(false);
  });

  it("allows zero weights for inactive formats when an active format remains", () => {
    const result = applyWeightsUpdate(
      defaultWeights(),
      { BR: 0, AR: 0 },
      ACTIVE
    );
    expect(result.ok).toBe(true);
  });
});

describe("applySettingsUpdate", () => {
  it("changes only the language when no weights are sent", () => {
    const result = applySettingsUpdate(
      defaultSettings(),
      { language: "es" },
      ACTIVE
    );
    expect(result).toEqual({
      ok: true,
      settings: { ...defaultSettings(), language: "es" }
    });
  });

  it("applies weights and language together", () => {
    const result = applySettingsUpdate(
      defaultSettings(),
      { weights: { AR: 10 }, language: "en-US" },
      ACTIVE
    );
    expect(result).toEqual({
      ok: true,
      settings: {
        weights: { ...defaultWeights(), AR: 10 },
        language: "en-US",
        interval: 5,
        clockOnPlateChange: true
      }
    });
  });

  it("changes only the interval when only it is sent", () => {
    const result = applySettingsUpdate(
      defaultSettings(),
      { interval: 30 },
      ACTIVE
    );
    expect(result).toEqual({
      ok: true,
      settings: { ...defaultSettings(), interval: 30 }
    });
  });

  it.each([
    ["below the minimum", 0],
    ["above the maximum", MAX_INTERVAL + 1],
    ["a fraction", 2.5],
    ["a non-number", "10"]
  ])("rejects an interval %s", (_label, interval) => {
    const result = applySettingsUpdate(defaultSettings(), { interval }, ACTIVE);
    expect(result.ok).toBe(false);
  });

  it("accepts the interval bounds", () => {
    for (const interval of [1, MAX_INTERVAL]) {
      expect(
        applySettingsUpdate(defaultSettings(), { interval }, ACTIVE).ok
      ).toBe(true);
    }
  });

  it.each([
    ["an unsupported language", { language: "fr" }],
    ["a language in the wrong case", { language: "pt-br" }],
    ["a non-string language", { language: 1 }],
    ["an empty body", {}],
    ["a non-object body", "es"]
  ])("rejects %s", (_label, update) => {
    expect(applySettingsUpdate(defaultSettings(), update, ACTIVE).ok).toBe(
      false
    );
  });

  it("changes only the clock option when only it is sent", () => {
    const result = applySettingsUpdate(
      defaultSettings(),
      { clockOnPlateChange: false },
      ACTIVE
    );
    expect(result).toEqual({
      ok: true,
      settings: { ...defaultSettings(), clockOnPlateChange: false }
    });
  });

  it("rejects a clock option that is not a boolean", () => {
    const result = applySettingsUpdate(
      defaultSettings(),
      { clockOnPlateChange: "no" },
      ACTIVE
    );
    expect(result.ok).toBe(false);
  });

  it("rejects invalid weights even when the language is valid", () => {
    const result = applySettingsUpdate(
      defaultSettings(),
      { weights: { AR: -1 }, language: "es" },
      ACTIVE
    );
    expect(result.ok).toBe(false);
  });
});

describe("loadSettings and saveSettings", () => {
  let dir: string;
  let file: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "settings-"));
    file = path.join(dir, "nested", "settings.json");
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it("returns defaults when no file exists yet", () => {
    expect(loadSettings(file, ACTIVE)).toEqual(defaultSettings());
  });

  it("round-trips saved settings, creating the directory as needed", () => {
    const settings = {
      weights: { ...defaultWeights(), AR: 3, UY: 7 },
      language: "es" as const,
      interval: 12,
      clockOnPlateChange: false
    };
    saveSettings(file, settings);
    expect(loadSettings(file, ACTIVE)).toEqual(settings);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(settings);
  });

  it("uses the default language for a file saved before languages existed", () => {
    const weights = { ...defaultWeights(), AR: 3 };
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ weights }));
    expect(loadSettings(file, ACTIVE)).toEqual({
      weights,
      language: "pt-BR",
      interval: 5,
      clockOnPlateChange: true
    });
  });

  it("uses the default interval for a file saved before intervals existed", () => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(
      file,
      JSON.stringify({ weights: defaultWeights(), language: "es" })
    );
    expect(loadSettings(file, ACTIVE)).toEqual({
      weights: defaultWeights(),
      language: "es",
      interval: 5,
      clockOnPlateChange: true
    });
  });

  it("defaults the clock option to on for a file saved before it existed", () => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(
      file,
      JSON.stringify({ weights: defaultWeights(), language: "es", interval: 3 })
    );
    expect(loadSettings(file, ACTIVE)).toEqual({
      weights: defaultWeights(),
      language: "es",
      interval: 3,
      clockOnPlateChange: true
    });
  });

  it("falls back to defaults when the stored interval is out of range", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(
      file,
      JSON.stringify({
        weights: defaultWeights(),
        language: "es",
        interval: MAX_INTERVAL + 1
      })
    );
    expect(loadSettings(file, ACTIVE)).toEqual(defaultSettings());
  });

  it("falls back to defaults for a corrupt file", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    saveSettings(file, defaultSettings());
    writeFileSync(file, "{not json");
    expect(loadSettings(file, ACTIVE)).toEqual(defaultSettings());
  });

  it("falls back to defaults when the stored weights are invalid", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    saveSettings(file, {
      weights: { ...defaultWeights(), AR: 0, UY: 0 },
      language: "es",
      interval: 5,
      clockOnPlateChange: true
    });
    expect(loadSettings(file, ACTIVE)).toEqual(defaultSettings());
  });

  it("falls back to defaults when the stored language is unsupported", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(
      file,
      JSON.stringify({ weights: defaultWeights(), language: "fr" })
    );
    expect(loadSettings(file, ACTIVE)).toEqual(defaultSettings());
  });
});
