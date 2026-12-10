export type LatestPlate = {
  plate: string;
  country: string;
  code: string;
  backgroundColor: string;
};

export async function fetchLatestPlate(): Promise<LatestPlate> {
  const response = await fetch("/api/latest");
  if (!response.ok) {
    throw new Error(`Failed to fetch latest plate: ${response.status}`);
  }

  const { latestPlate } = (await response.json()) as {
    latestPlate: LatestPlate;
  };
  return latestPlate;
}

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

export async function updateSettings(changes: SettingsChanges): Promise<void> {
  const response = await fetch("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes)
  });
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
