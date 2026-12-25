import {
  closeSync,
  copyFileSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from "node:fs";
import path from "node:path";

import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  MAX_INTERVAL,
  MAX_WEIGHT,
  MIN_INTERVAL,
  MIN_WEIGHT,
  type Language
} from "../shared/limits.ts";
import type { ValidationError } from "../shared/protocol.ts";
import PlateFormats from "./PlateFormats.ts";

const DEFAULT_WEIGHT = 100;
const DEFAULT_INTERVAL = 5;
const DEFAULT_CLOCK_ON_PLATE_CHANGE = true;

// Keyed by format code.
export type PlateWeights = Record<string, number>;

// Seconds between each plate generation. When `clockOnPlateChange` is true the
// clock only advances with a new plate instead of every second.
export type Settings = {
  weights: PlateWeights;
  language: Language;
  interval: number;
  clockOnPlateChange: boolean;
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

function totalWeight(weights: PlateWeights): number {
  return Object.keys(PlateFormats).reduce(
    (sum, format) => sum + (weights[format] ?? 0),
    0
  );
}

function isLanguage(value: unknown): value is Language {
  return (LANGUAGES as readonly unknown[]).includes(value);
}

function isWeight(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= MIN_WEIGHT &&
    (value as number) <= MAX_WEIGHT
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
  update: unknown
): WeightsUpdateResult {
  if (!isObject(update)) {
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
    if (!isWeight(weight)) {
      return {
        ok: false,
        error: {
          key: "validation.weightOutOfRange",
          values: { format, min: MIN_WEIGHT, max: MAX_WEIGHT }
        }
      };
    }
    next[format] = weight;
  }

  if (totalWeight(next) === 0) {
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
  update: unknown
): SettingsUpdateResult {
  if (!isObject(update)) {
    return {
      ok: false,
      error: { key: "validation.expectedSettingsObject" }
    };
  }

  const { weights, language, interval, clockOnPlateChange } = update;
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
    const result = applyWeightsUpdate(current.weights, weights);
    if (!result.ok) return result;
    next = { ...next, weights: result.weights };
  }
  if (language !== undefined) {
    if (!isLanguage(language)) {
      return {
        ok: false,
        error: {
          key: "validation.unsupportedLanguage",
          // String() throws on objects such as { toString: null }.
          values: {
            language: typeof language === "string" ? language : typeof language
          }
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

// Keeps every usable field of a stored file, and names the ones it had to drop.
function recoverSettings(raw: unknown): {
  settings: Settings;
  problems: string[];
} {
  let settings = defaultSettings();
  const problems: string[] = [];
  if (!isObject(raw)) {
    return { settings, problems: ["validation.expectedSettingsObject"] };
  }

  const apply = (update: Record<string, unknown>) => {
    const result = applySettingsUpdate(settings, update);
    if (result.ok) settings = result.settings;
    else problems.push(result.error.key);
  };

  for (const field of ["language", "interval", "clockOnPlateChange"]) {
    if (raw[field] !== undefined) apply({ [field]: raw[field] });
  }

  const { weights } = raw;
  if (isObject(weights)) {
    const entries = Object.entries(weights);
    const usable = entries.filter(
      ([format, weight]) =>
        Object.hasOwn(PlateFormats, format) && isWeight(weight)
    );
    if (usable.length < entries.length) problems.push("unusable weights");
    apply({ weights: Object.fromEntries(usable) });
  } else if (weights !== undefined) {
    apply({ weights });
  }

  return { settings, problems };
}

// The next save overwrites the file, so whatever could not be loaded is kept
// next to it. An unreadable file cannot be copied and is moved instead.
function backUp(file: string): void {
  const backup = `${file}.bad`;
  try {
    try {
      copyFileSync(file, backup);
    } catch {
      renameSync(file, backup);
    }
    console.warn(`Kept the previous settings in ${backup}`);
  } catch (error) {
    console.warn(`Could not back up ${file}`, error);
  }
}

// Never throws, so a bad settings file cannot prevent the server from starting.
export function loadSettings(file: string): Settings {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn(
        `Could not read settings from ${file}, using defaults`,
        error
      );
      backUp(file);
    }
    return defaultSettings();
  }

  const { settings, problems } = recoverSettings(raw);
  if (problems.length > 0) {
    console.warn(
      `Ignoring invalid settings in ${file}: ${problems.join(", ")}`
    );
    backUp(file);
  }
  return settings;
}

// Returns why settings could not be saved, so the operator hears at startup
// instead of on the first change.
export function settingsWriteError(file: string): Error | undefined {
  const probe = `${file}.probe`;
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(probe, "");
    rmSync(probe);
    return undefined;
  } catch (error) {
    return error as Error;
  }
}

// Synchronous on purpose: concurrent updates are written in the order they
// were applied, so the file always matches the in-memory state.
export function saveSettings(file: string, settings: Settings): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const tempFile = `${file}.tmp`;
  const content = `${JSON.stringify(
    {
      weights: settings.weights,
      language: settings.language,
      interval: settings.interval,
      clockOnPlateChange: settings.clockOnPlateChange
    },
    null,
    2
  )}\n`;
  const descriptor = openSync(tempFile, "w");
  try {
    writeFileSync(descriptor, content);
    // Without this, a power cut after the rename can leave an empty file.
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
  renameSync(tempFile, file);
}
