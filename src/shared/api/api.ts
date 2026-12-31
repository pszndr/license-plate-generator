import type {
  SettingsChanges,
  SettingsPayload,
  ValidationError
} from "../../../shared/protocol.ts";

export type {
  PlateHistoryEntry,
  SettingsChanges,
  SettingsPayload
} from "../../../shared/protocol.ts";
export type { GeneratedPlate as LatestPlate } from "../../../shared/protocol.ts";

// Saves run one at a time, so a request that never answers must not block them.
const REQUEST_TIMEOUT_MS = 10_000;

export async function fetchSettings(): Promise<SettingsPayload> {
  const response = await fetch("/api/settings");
  if (!response.ok) {
    throw new Error(`Failed to fetch settings: ${response.status}`);
  }
  return (await response.json()) as SettingsPayload;
}

// Carries a translation key from the server so the UI can show it in the
// current language.
export class SettingsValidationError extends Error {
  readonly issue: ValidationError;

  constructor(issue: ValidationError) {
    super(issue.key);
    this.name = "SettingsValidationError";
    this.issue = issue;
  }
}

// Thrown when the server requires a settings token and the request did not
// carry an accepted one (HTTP 401). The UI prompts for it; the message here is
// for logs only.
export class SettingsAuthError extends Error {
  constructor() {
    super("Settings update requires a token");
    this.name = "SettingsAuthError";
  }
}

// Any other rejection. The server's English text is not meant for the UI.
export class SettingsRequestError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Failed to save settings: ${status}`);
    this.name = "SettingsRequestError";
    this.status = status;
  }
}

export async function updateSettings(
  changes: SettingsChanges,
  token?: string
): Promise<SettingsPayload> {
  const response = await fetch("/api/settings", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(changes),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (response.status === 401) throw new SettingsAuthError();
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: string | ValidationError;
    };
    if (typeof body.error === "object" && body.error !== null) {
      throw new SettingsValidationError(body.error);
    }
    throw new SettingsRequestError(response.status);
  }
  return (await response.json()) as SettingsPayload;
}
