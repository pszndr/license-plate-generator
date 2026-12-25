import type { AddressInfo } from "node:net";
import path from "node:path";

import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { settingsWriteError } from "./settings.ts";

const SHUTDOWN_TIMEOUT_MS = 5000;

function fail(error: unknown): never {
  console.error(
    `Could not start the server: ${error instanceof Error ? error.message : error}`
  );
  process.exit(1);
}

function start() {
  try {
    const { port, settingsFile } = readConfig(
      process.env,
      path.resolve(import.meta.dirname, "../data/settings.json")
    );
    return { port, settingsFile, ...createApp({ settingsFile }) };
  } catch (error) {
    fail(error);
  }
}

const { port, settingsFile, server, close } = start();

server.on("error", fail);
server.listen(port, () => {
  console.log(
    `Listening on port ${(server.address() as AddressInfo).port}, settings in ${settingsFile}`
  );
  const writeError = settingsWriteError(settingsFile);
  if (writeError) {
    console.warn(`Settings cannot be saved: ${writeError.message}`);
  }
  if (!process.env.SETTINGS_TOKEN) {
    console.warn(
      "SETTINGS_TOKEN is not set: anyone who can reach this server can change the settings."
    );
  }
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  // Registered once, so a second signal stops the process immediately.
  process.once(signal, () => {
    console.log(`Received ${signal}, shutting down`);
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    void close().then(() => process.exit(0));
  });
}
