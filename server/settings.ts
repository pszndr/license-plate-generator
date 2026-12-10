import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import PlateFormats from "./PlateFormats.ts";

export const MIN_WEIGHT = 0;
export const MAX_WEIGHT = 100;
const DEFAULT_WEIGHT = 100;

export const LANGUAGES = ["pt-BR", "es", "en-US"] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = "pt-BR";

export const MIN_INTERVAL = 1;
export const MAX_INTERVAL = 60;
const DEFAULT_INTERVAL = 5;
const DEFAULT_CLOCK_ON_PLATE_CHANGE = true;

// Keyed by format code. Covers every known format, not just the ones enabled
// on the command line, so a format keeps its weight when it is re-enabled.
export type PlateWeights = Record<string, number>;

// Seconds between each plate generation. When `clockOnPlateChange` is true the
// clock only advances with a new plate instead of every second.
export type Settings = {
  weights: PlateWeights;
  language: Language;
  interval: number;
  clockOnPlateChange: boolean;
};

// `key` is a translation key on the client (`validation.*`); `values` fills its
// placeholders. Messages are translated in the browser, not on the server.
export type ValidationError = {
  key: string;
  values?: Record<string, string | number>;
};

export type WeightsUpdateResult =
  { ok: true; weights: PlateWeights } | { ok: false; error: ValidationError };

export type SettingsUpdateResult =
  { ok: true; settings: Settings } | { ok: false; error: ValidationError };

export function defaultWeights(): PlateWeights {
  return Object.fromEntries(
    Object.keys(PlateFormats).map(format => [format, DEFAULT_WEIGHT])
  );
}

export function defaultSettings(): Settings {
  return {
    weights: defaultWeights(),
    language: DEFAULT_LANGUAGE,
    interval: DEFAULT_INTERVAL,
    clockOnPlateChange: DEFAULT_CLOCK_ON_PLATE_CHANGE
  };
}

function totalActiveWeight(
  weights: PlateWeights,
  activeFormats: readonly string[]
): number {
  return activeFormats.reduce((sum, format) => sum + (weights[format] ?? 0), 0);
}

function isLanguage(value: unknown): value is Language {
  return (LANGUAGES as readonly unknown[]).includes(value);
}

function isInterval(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= MIN_INTERVAL &&
    (value as number) <= MAX_INTERVAL
  );
}

// Applies a partial update (only the formats that changed) on top of the
// current weights, rejecting anything that would make the generator unusable.
export function applyWeightsUpdate(
  current: PlateWeights,
  update: unknown,
  activeFormats: readonly string[]
): WeightsUpdateResult {
  if (typeof update !== "object" || update === null || Array.isArray(update)) {
    return {
      ok: false,
      error: { key: "validation.expectedWeightsObject" }
    };
  }

  const next: PlateWeights = { ...current };
  for (const [format, weight] of Object.entries(update)) {
    if (!Object.hasOwn(PlateFormats, format)) {
      return {
        ok: false,
        error: { key: "validation.unknownFormat", values: { format } }
      };
    }
    if (
      !Number.isInteger(weight) ||
      (weight as number) < MIN_WEIGHT ||
      (weight as number) > MAX_WEIGHT
    ) {
      return {
        ok: false,
        error: {
          key: "validation.weightOutOfRange",
          values: { format, min: MIN_WEIGHT, max: MAX_WEIGHT }
        }
      };
    }
    next[format] = weight as number;
  }

  if (totalActiveWeight(next, activeFormats) === 0) {
    return {
      ok: false,
      error: { key: "validation.noActiveWeight" }
    };
  }
  return { ok: true, weights: next };
}

// Applies a partial update on top of the current settings. The body may carry
// `weights`, `language`, `interval`, `clockOnPlateChange`, or any combination;
// absent fields stay unchanged.
export function applySettingsUpdate(
  current: Settings,
  update: unknown,
  activeFormats: readonly string[]
): SettingsUpdateResult {
  if (typeof update !== "object" || update === null || Array.isArray(update)) {
    return {
      ok: false,
      error: { key: "validation.expectedSettingsObject" }
    };
  }

  const { weights, language, interval, clockOnPlateChange } = update as {
    weights?: unknown;
    language?: unknown;
    interval?: unknown;
    clockOnPlateChange?: unknown;
  };
  if (
    weights === undefined &&
    language === undefined &&
    interval === undefined &&
    clockOnPlateChange === undefined
  ) {
    return {
      ok: false,
      error: { key: "validation.emptySettingsUpdate" }
    };
  }

  let next = current;
  if (weights !== undefined) {
    const result = applyWeightsUpdate(current.weights, weights, activeFormats);
    if (!result.ok) return result;
    next = { ...next, weights: result.weights };
  }
  if (language !== undefined) {
    if (!isLanguage(language)) {
      return {
        ok: false,
        error: {
          key: "validation.unsupportedLanguage",
          values: { language: String(language) }
        }
      };
    }
    next = { ...next, language };
  }
  if (interval !== undefined) {
    if (!isInterval(interval)) {
      return {
        ok: false,
        error: {
          key: "validation.intervalOutOfRange",
          values: { min: MIN_INTERVAL, max: MAX_INTERVAL }
        }
      };
    }
    next = { ...next, interval };
  }
  if (clockOnPlateChange !== undefined) {
    if (typeof clockOnPlateChange !== "boolean") {
      return {
        ok: false,
        error: { key: "validation.clockOnPlateChangeNotBoolean" }
      };
    }
    next = { ...next, clockOnPlateChange };
  }
  return { ok: true, settings: next };
}

// Falls back to defaults when the file is missing or invalid, so a corrupt
// settings file never prevents the server from starting.
export function loadSettings(
  file: string,
  activeFormats: readonly string[]
): Settings {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn(
        `Could not read settings from ${file}, using defaults`,
        error
      );
    }
    return defaultSettings();
  }

  const result = applySettingsUpdate(defaultSettings(), raw, activeFormats);
  if (!result.ok) {
    console.warn(`Ignoring invalid settings in ${file}: ${result.error.key}`);
    return defaultSettings();
  }
  return result.settings;
}

// Synchronous on purpose: concurrent updates are written in the order they
// were applied, so the file always matches the in-memory state.
export function saveSettings(file: string, settings: Settings): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const tempFile = `${file}.tmp`;
  writeFileSync(
    tempFile,
    `${JSON.stringify(
      {
        weights: settings.weights,
        language: settings.language,
        interval: settings.interval,
        clockOnPlateChange: settings.clockOnPlateChange
      },
      null,
      2
    )}\n`
  );
  renameSync(tempFile, file);
}
