export type LatestPlate = {
  plate: string;
  country: string;
  code: string;
  backgroundColor: string;
};

export type PlateHistoryEntry = LatestPlate & {
  id: number;
  generatedAt: string;
};

export type SettingsPayload = {
  formats: string[];
  languages: string[];
  language: string;
  weights: Record<string, number>;
  interval: number;
  clockOnPlateChange: boolean;
};

export type SettingsChanges = {
  weights?: Record<string, number>;
  language?: string;
  interval?: number;
  clockOnPlateChange?: boolean;
};

export async function fetchSettings(): Promise<SettingsPayload> {
  const response = await fetch("/api/settings");
  if (!response.ok) {
    throw new Error(`Failed to fetch settings: ${response.status}`);
  }
  return (await response.json()) as SettingsPayload;
}

export type SettingsValidationIssue = {
  key: string;
  values?: Record<string, string | number>;
};

// Carries a translation key from the server so the UI can show it in the
// current language.
export class SettingsValidationError extends Error {
  readonly issue: SettingsValidationIssue;

  constructor(issue: SettingsValidationIssue) {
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

export async function updateSettings(
  changes: SettingsChanges,
  token?: string
): Promise<void> {
  const response = await fetch("/api/settings", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(changes)
  });
  if (response.status === 401) throw new SettingsAuthError();
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: string | SettingsValidationIssue;
    };
    if (typeof body.error === "object" && body.error !== null) {
      throw new SettingsValidationError(body.error);
    }
    throw new Error(
      body.error ?? `Failed to save settings: ${response.status}`
    );
  }
}
