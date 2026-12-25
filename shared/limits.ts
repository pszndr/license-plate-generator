export const LANGUAGES = ["pt-BR", "es", "en-US"] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = "pt-BR";

export const MIN_WEIGHT = 0;
export const MAX_WEIGHT = 100;

// Seconds between plates.
export const MIN_INTERVAL = 1;
export const MAX_INTERVAL = 60;
