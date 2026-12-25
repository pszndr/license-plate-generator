import {
  chmodSync,
  existsSync,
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
  saveSettings,
  settingsWriteError
} from "./settings.ts";
import { MAX_INTERVAL, MAX_WEIGHT } from "../shared/limits.ts";

describe("applyWeightsUpdate", () => {
  it("merges a partial update over the current weights", () => {
    const result = applyWeightsUpdate(defaultWeights(), { AR: 10 });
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
    expect(applyWeightsUpdate(defaultWeights(), update).ok).toBe(false);
  });

  const allZero = () =>
    Object.fromEntries(Object.keys(defaultWeights()).map(code => [code, 0]));

  it("rejects an update that leaves no format with a weight", () => {
    const result = applyWeightsUpdate(defaultWeights(), allZero());
    expect(result.ok).toBe(false);
  });

  it("allows zero weights while another format keeps one", () => {
    const result = applyWeightsUpdate(defaultWeights(), { BR: 0, AR: 0 });
    expect(result.ok).toBe(true);
  });
});

describe("applySettingsUpdate", () => {
  it("changes only the language when no weights are sent", () => {
    const result = applySettingsUpdate(defaultSettings(), { language: "es" });
    expect(result).toEqual({
      ok: true,
      settings: { ...defaultSettings(), language: "es" }
    });
  });

  it("applies weights and language together", () => {
    const result = applySettingsUpdate(defaultSettings(), {
      weights: { AR: 10 },
      language: "en-US"
    });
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
    const result = applySettingsUpdate(defaultSettings(), { interval: 30 });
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
    const result = applySettingsUpdate(defaultSettings(), { interval });
    expect(result.ok).toBe(false);
  });

  it("accepts the interval bounds", () => {
    for (const interval of [1, MAX_INTERVAL]) {
      expect(applySettingsUpdate(defaultSettings(), { interval }).ok).toBe(
        true
      );
    }
  });

  it.each([
    ["an unsupported language", { language: "fr" }],
    ["a language in the wrong case", { language: "pt-br" }],
    ["a non-string language", { language: 1 }],
    ["an empty body", {}],
    ["a non-object body", "es"]
  ])("rejects %s", (_label, update) => {
    expect(applySettingsUpdate(defaultSettings(), update).ok).toBe(false);
  });

  it("rejects a language that cannot be converted to a string", () => {
    const result = applySettingsUpdate(defaultSettings(), {
      language: { toString: null, valueOf: null }
    });
    expect(result).toEqual({
      ok: false,
      error: {
        key: "validation.unsupportedLanguage",
        values: { language: "object" }
      }
    });
  });

  it("changes only the clock option when only it is sent", () => {
    const result = applySettingsUpdate(defaultSettings(), {
      clockOnPlateChange: false
    });
    expect(result).toEqual({
      ok: true,
      settings: { ...defaultSettings(), clockOnPlateChange: false }
    });
  });

  it("rejects a clock option that is not a boolean", () => {
    const result = applySettingsUpdate(defaultSettings(), {
      clockOnPlateChange: "no"
    });
    expect(result.ok).toBe(false);
  });

  it("rejects invalid weights even when the language is valid", () => {
    const result = applySettingsUpdate(defaultSettings(), {
      weights: { AR: -1 },
      language: "es"
    });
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
    expect(loadSettings(file)).toEqual(defaultSettings());
  });

  it("round-trips saved settings, creating the directory as needed", () => {
    const settings = {
      weights: { ...defaultWeights(), AR: 3, UY: 7 },
      language: "es" as const,
      interval: 12,
      clockOnPlateChange: false
    };
    saveSettings(file, settings);
    expect(loadSettings(file)).toEqual(settings);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(settings);
  });

  it("uses the default language for a file saved before languages existed", () => {
    const weights = { ...defaultWeights(), AR: 3 };
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ weights }));
    expect(loadSettings(file)).toEqual({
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
    expect(loadSettings(file)).toEqual({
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
    expect(loadSettings(file)).toEqual({
      weights: defaultWeights(),
      language: "es",
      interval: 3,
      clockOnPlateChange: true
    });
  });

  function writeRaw(content: string) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }

  const backup = () => readFileSync(`${file}.bad`, "utf8");

  it.each([
    ["an out of range interval", { interval: MAX_INTERVAL + 1 }],
    ["an unsupported language", { language: "fr" }],
    ["a language that cannot be stringified", { language: { toString: null } }],
    ["a non-boolean clock option", { clockOnPlateChange: "no" }],
    ["weights that are not an object", { weights: 3 }]
  ])("keeps the other fields and a backup with %s", (_label, invalid) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const valid = {
      weights: { ...defaultWeights(), AR: 3 },
      language: "es",
      interval: 12,
      clockOnPlateChange: false
    };
    const content = JSON.stringify({ ...valid, ...invalid });
    writeRaw(content);

    const defaults = defaultSettings();
    const [field] = Object.keys(invalid) as (keyof typeof defaults)[];
    expect(loadSettings(file)).toEqual({
      ...valid,
      [field]: defaults[field]
    });
    expect(backup()).toBe(content);
  });

  it("ignores unknown formats and invalid weights, keeping the rest", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    writeRaw(JSON.stringify({ weights: { XX: 1, AR: -1, UY: 7 } }));
    expect(loadSettings(file).weights).toEqual({
      ...defaultWeights(),
      UY: 7
    });
  });

  it.each([
    ["corrupt JSON", "{not json"],
    ["a non-object root", "[1]"]
  ])("falls back to defaults and keeps a backup of %s", (_label, content) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    writeRaw(content);
    expect(loadSettings(file)).toEqual(defaultSettings());
    expect(backup()).toBe(content);
  });

  it("falls back to default weights when none of the stored ones is usable", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    saveSettings(file, {
      weights: Object.fromEntries(
        Object.keys(defaultWeights()).map(code => [code, 0])
      ),
      language: "es",
      interval: 5,
      clockOnPlateChange: true
    });
    expect(loadSettings(file)).toEqual({
      ...defaultSettings(),
      language: "es"
    });
  });

  it("reports whether settings can be written", () => {
    expect(settingsWriteError(file)).toBeUndefined();
    writeRaw("{}");
    expect(settingsWriteError(path.join(file, "below-a-file"))).toBeInstanceOf(
      Error
    );
  });

  it("does not create a backup for a valid file", () => {
    saveSettings(file, defaultSettings());
    loadSettings(file);
    expect(existsSync(`${file}.bad`)).toBe(false);
  });

  it("moves an unreadable file aside so a save cannot destroy it", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    writeRaw("secret");
    chmodSync(file, 0o000);
    expect(loadSettings(file)).toEqual(defaultSettings());
    chmodSync(`${file}.bad`, 0o600);
    expect(backup()).toBe("secret");
  });
});
