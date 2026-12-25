// The REST and socket contract between the server and the browser. Types only.
import type { Language } from "./limits.ts";

export type GeneratedPlate = {
  plate: string;
  country: string;
  code: string;
  backgroundColor: string;
};

export type PlateHistoryEntry = GeneratedPlate & {
  id: number;
  generatedAt: string;
};

export type SettingsPayload = {
  // `revision` orders payloads from one server process, named by `instanceId`.
  instanceId: string;
  revision: number;
  formats: string[];
  languages: readonly Language[];
  language: Language;
  weights: Record<string, number>;
  interval: number;
  clockOnPlateChange: boolean;
};

export type SettingsChanges = {
  weights?: Record<string, number>;
  language?: Language;
  interval?: number;
  clockOnPlateChange?: boolean;
};

// `key` is a translation key on the client (`validation.*`); `values` fills its
// placeholders. Messages are translated in the browser, not on the server.
export type ValidationError = {
  key: string;
  values?: Record<string, string | number>;
};

export type ServerTime = {
  instant: string;
  timeZone: string;
};

// A duration rather than an instant, so the viewer's clock does not matter.
export type NextPlateDue = {
  remainingMs: number;
  intervalSeconds: number;
};

export type ServerToClientEvents = {
  generate: (plate: GeneratedPlate) => void;
  serverTime: (time: ServerTime) => void;
  settings: (settings: SettingsPayload) => void;
  history: (history: PlateHistoryEntry[]) => void;
  nextPlate: (next: NextPlateDue) => void;
};

export type ClientToServerEvents = {
  requestState: () => void;
};
