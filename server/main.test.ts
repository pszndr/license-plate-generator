import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const MAIN = path.join(import.meta.dirname, "main.ts");

describe("main", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "main-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function start(port: string) {
    const child = spawn(process.execPath, [MAIN], {
      env: {
        ...process.env,
        SERVER_PORT: port,
        SETTINGS_FILE: path.join(dir, "settings.json")
      },
      timeout: 10000
    });
    let output = "";
    child.stdout.on("data", chunk => (output += chunk));
    child.stderr.on("data", chunk => (output += chunk));
    const exit = once(child, "close").then(([code]) => code as number | null);
    return { child, exit, output: () => output };
  }

  it("logs where it listens and exits cleanly on SIGTERM", async () => {
    const server = start("0");
    await once(server.child.stdout, "data");
    server.child.kill("SIGTERM");

    expect(await server.exit).toBe(0);
    expect(server.output()).toMatch(/Listening on port [1-9]\d*/);
    expect(server.output()).toContain(path.join(dir, "settings.json"));
  });

  it("fails with a message for an invalid port", async () => {
    const server = start("abc");
    expect(await server.exit).toBe(1);
    expect(server.output()).toContain('Invalid port "abc"');
  });

  it("fails with a message when the port is taken", async () => {
    const blocker = net.createServer();
    await new Promise<void>(resolve => blocker.listen(0, resolve));
    const server = start(String((blocker.address() as net.AddressInfo).port));

    expect(await server.exit).toBe(1);
    expect(server.output()).toContain("Could not start the server");
    blocker.close();
  });
});
