import path from "node:path";

const DEFAULT_PORT = 2000;
const MAX_PORT = 65535;

// Throws instead of guessing: listen() treats a non-numeric port as a socket path.
export function readConfig(
  env: Record<string, string | undefined>,
  defaultSettingsFile: string
): { port: number; settingsFile: string } {
  const value = env.SERVER_PORT || env.PORT;
  const port = value ? Number(value) : DEFAULT_PORT;
  if (value && (!/^\d+$/.test(value) || port > MAX_PORT)) {
    throw new Error(
      `Invalid port ${JSON.stringify(value)}: expected 0 to ${MAX_PORT}`
    );
  }
  return {
    port,
    settingsFile: env.SETTINGS_FILE
      ? path.resolve(env.SETTINGS_FILE)
      : defaultSettingsFile
  };
}
