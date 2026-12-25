import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { io as connect, type Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp, type AppTimers } from "./app.ts";

type Timer = { callback: () => void; ms: number; nextAt: number };

// Controllable stand-in for setInterval/clearInterval so tests decide when a
// tick happens. Real timers stay in place for the Socket.IO handshake itself.
function createFakeTimers() {
  const active = new Set<Timer>();
  let now = 0;
  const timers: AppTimers = {
    setInterval: (callback, ms) => {
      const timer = { callback, ms, nextAt: now + ms };
      active.add(timer);
      return timer;
    },
    clearInterval: handle => {
      active.delete(handle as Timer);
    },
    now: () => now
  };
  const advance = (ms: number) => {
    const target = now + ms;
    for (;;) {
      const due = [...active]
        .filter(timer => timer.nextAt <= target)
        .sort((a, b) => a.nextAt - b.nextAt)[0];
      if (!due) break;
      now = due.nextAt;
      due.nextAt += due.ms;
      due.callback();
    }
    now = target;
  };
  return { timers, advance, count: () => active.size };
}

describe("createApp", () => {
  let dir: string;
  let timersApi: ReturnType<typeof createFakeTimers>;
  let instance: ReturnType<typeof createApp>;
  let baseUrl: string;
  let clients: Socket[];
  let savedToken: string | undefined;

  beforeEach(async () => {
    savedToken = process.env.SETTINGS_TOKEN;
    delete process.env.SETTINGS_TOKEN;
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    dir = mkdtempSync(path.join(tmpdir(), "plates-"));
    timersApi = createFakeTimers();
    instance = createApp({
      settingsFile: path.join(dir, "settings.json"),
      timers: timersApi.timers
    });
    await new Promise<void>(resolve => instance.server.listen(0, resolve));
    baseUrl = `http://localhost:${(instance.server.address() as AddressInfo).port}`;
    clients = [];
  });

  afterEach(() => {
    for (const client of clients) client.disconnect();
    instance.close();
    rmSync(dir, { recursive: true, force: true });
    if (savedToken === undefined) delete process.env.SETTINGS_TOKEN;
    else process.env.SETTINGS_TOKEN = savedToken;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  // Registers listeners before connecting so the initial snapshot is not missed.
  function connectClient() {
    const client = connect(baseUrl, { autoConnect: false });
    clients.push(client);
    const received: Record<string, unknown[]> = {};
    for (const event of [
      "generate",
      "serverTime",
      "settings",
      "history",
      "nextPlate"
    ]) {
      received[event] = [];
      client.on(event, payload => received[event].push(payload));
    }
    return { client, received };
  }

  async function waitFor(condition: () => boolean) {
    await vi.waitFor(() => expect(condition()).toBe(true));
  }

  const snapshotComplete = (received: Record<string, unknown[]>, n = 1) =>
    Object.values(received).every(list => list.length >= n);

  function putSettings(body: object) {
    return fetch(`${baseUrl}/api/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  }

  it("sends the full snapshot to a new client, with the startup plate in history", async () => {
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    const history = received.history[0] as { id: number; plate: string }[];
    const generated = received.generate[0] as { plate: string };
    expect(history).toHaveLength(1);
    expect(typeof history[0].id).toBe("number");
    expect(history[0].plate).toBe(generated.plate);
  });

  it("stamps each history entry with the time its plate was generated", async () => {
    await putSettings({ interval: 1 });
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    const [startup] = received.history[0] as { generatedAt: string }[];
    expect(Math.abs(Date.now() - Date.parse(startup.generatedAt))).toBeLessThan(
      5000
    );

    timersApi.advance(1000);
    await waitFor(() => received.history.length === 2);
    const [latest, older] = received.history[1] as { generatedAt: string }[];
    expect(Date.parse(latest.generatedAt)).toBeGreaterThanOrEqual(
      Date.parse(older.generatedAt)
    );
    expect(older.generatedAt).toBe(startup.generatedAt);
  });

  it("re-sends the snapshot on requestState", async () => {
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    client.emit("requestState");
    await waitFor(() => snapshotComplete(received, 2));
  });

  it("broadcasts a new plate and history to every client", async () => {
    const first = connectClient();
    const second = connectClient();
    first.client.connect();
    second.client.connect();
    await waitFor(
      () =>
        snapshotComplete(first.received) && snapshotComplete(second.received)
    );

    timersApi.advance(5000);

    await waitFor(() =>
      [first, second].every(
        ({ received }) =>
          received.generate.length === 2 && received.history.length === 2
      )
    );
    for (const { received } of [first, second]) {
      const history = received.history[1] as { id: number }[];
      expect(history).toHaveLength(2);
      expect(history[0].id).toBeGreaterThan(history[1].id);
    }
  });

  it("restarts the generation timer when the interval changes", async () => {
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    expect((await putSettings({ interval: 10 })).status).toBe(200);
    timersApi.advance(9000);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(received.generate).toHaveLength(1);

    timersApi.advance(1000);
    await waitFor(() => received.generate.length === 2);
  });

  type Due = { remainingMs: number; intervalSeconds: number };

  it("tells clients how long until the next plate, on connect and after each plate", async () => {
    await putSettings({ interval: 10 });
    timersApi.advance(4000);
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));
    expect(received.nextPlate[0]).toEqual({
      remainingMs: 6000,
      intervalSeconds: 10
    });

    timersApi.advance(6000);
    await waitFor(() => received.nextPlate.length === 2);
    expect(received.nextPlate[1]).toEqual({
      remainingMs: 10000,
      intervalSeconds: 10
    });
  });

  it("counts a changed interval from the last plate", async () => {
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    for (const interval of [10, 11, 10]) {
      timersApi.advance(3000);
      await putSettings({ interval });
    }
    await waitFor(() => received.nextPlate.length === 4);
    expect((received.nextPlate as Due[]).at(-1)!.remainingMs).toBe(1000);

    timersApi.advance(1000);
    await waitFor(() => received.generate.length === 2);
  });

  it("generates at once when the new interval has already passed", async () => {
    await putSettings({ interval: 60 });
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    timersApi.advance(30000);
    await putSettings({ interval: 5 });
    timersApi.advance(0);
    await waitFor(() => received.generate.length === 2);
  });

  it("sends the clock every second only while clients are connected", async () => {
    await putSettings({ clockOnPlateChange: false });
    const emit = vi.spyOn(instance.io, "emit");

    timersApi.advance(1000);
    expect(emit).not.toHaveBeenCalledWith("serverTime", expect.anything());

    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));
    emit.mockClear();

    timersApi.advance(1000);
    expect(emit).toHaveBeenCalledWith("serverTime", expect.anything());
  });

  it("sends the clock with each plate when clockOnPlateChange is on", async () => {
    await putSettings({ clockOnPlateChange: true });
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    timersApi.advance(1000);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(received.serverTime).toHaveLength(1);

    timersApi.advance(4000);
    await waitFor(() => received.serverTime.length === 2);
  });

  function statusFor(host: string, route = "/api/settings") {
    return new Promise<number | undefined>((resolve, reject) => {
      http
        .get(`${baseUrl}${route}`, { headers: { Host: host } }, res => {
          res.resume();
          resolve(res.statusCode);
        })
        .on("error", reject);
    });
  }

  it("does not ask browsers to upgrade to HTTPS, so plain HTTP on a LAN works", async () => {
    const response = await fetch(`${baseUrl}/api/settings`);
    expect(response.headers.get("content-security-policy")).not.toContain(
      "upgrade-insecure-requests"
    );
  });

  it("rejects unknown Host names while no token is set", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const socketRoute = "/socket.io/?EIO=4&transport=polling";

    expect(await statusFor("rebound.example.com")).toBe(403);
    expect(await statusFor("rebound.example.com", socketRoute)).toBe(403);
    expect(await statusFor("192.168.0.10:2000")).toBe(200);
    expect(await statusFor("192.168.0.10:2000", socketRoute)).toBe(200);
    warn.mockRestore();
  });

  // Replaces the running instance with one that reads the stubbed environment.
  async function restart(clientDir?: string) {
    instance.close();
    instance = createApp({
      clientDir,
      settingsFile: path.join(dir, "settings.json"),
      timers: timersApi.timers
    });
    await new Promise<void>(resolve => instance.server.listen(0, resolve));
    baseUrl = `http://localhost:${(instance.server.address() as AddressInfo).port}`;
  }

  const logged = (method: "log" | "warn") =>
    vi.mocked(console[method]).mock.calls.join("\n");

  it("answers a burst of requestState with one snapshot now and one later", async () => {
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    for (let i = 0; i < 50; i++) client.emit("requestState");
    await waitFor(() => snapshotComplete(received, 2));
    await new Promise(resolve => setTimeout(resolve, 1200));

    expect(received.history).toHaveLength(3);
  });

  function socketStatus(headers: Record<string, string>) {
    return new Promise<number | undefined>((resolve, reject) => {
      http
        .get(
          `${baseUrl}/socket.io/?EIO=4&transport=polling`,
          { headers },
          res => {
            res.resume();
            resolve(res.statusCode);
          }
        )
        .on("error", reject);
    });
  }

  it("accepts sockets from a listed origin when a proxy rewrites Host", async () => {
    const headers = { Origin: "https://plates.example.com" };
    expect(await socketStatus(headers)).toBe(403);
    expect(logged("warn")).toContain("https://plates.example.com");

    vi.stubEnv("ALLOWED_ORIGINS", "https://plates.example.com/");
    await restart();
    expect(await socketStatus(headers)).toBe(200);
    expect(await socketStatus({ Origin: "https://evil.example.com" })).toBe(
      403
    );
  });

  function exhaustLimit(forwardedFor: string) {
    return Promise.all(
      Array.from({ length: 31 }, () =>
        fetch(`${baseUrl}/api/settings`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "X-Forwarded-For": forwardedFor
          },
          body: "{}"
        }).then(response => response.status)
      )
    );
  }

  it("rate limits each forwarded client separately with TRUST_PROXY", async () => {
    vi.stubEnv("TRUST_PROXY", "1");
    await restart();

    expect(await exhaustLimit("203.0.113.1")).toContain(429);
    const other = await fetch(`${baseUrl}/api/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.2"
      },
      body: JSON.stringify({ interval: 9 })
    });

    expect(other.status).toBe(200);
    expect(logged("warn")).toContain("Rate limit reached for 203.0.113.1");
    expect(logged("log")).toContain("Settings updated by 203.0.113.2");
  });

  it("logs rejected tokens without printing them", async () => {
    vi.stubEnv("SETTINGS_TOKEN", "right-token");
    await restart();

    const response = await fetch(`${baseUrl}/api/settings`, {
      method: "PUT",
      headers: { Authorization: "Bearer wrong-token" }
    });

    expect(response.status).toBe(401);
    expect(logged("warn")).toContain("Unauthorized settings update");
    expect(logged("warn")).not.toContain("-token");
  });

  it("reports health", async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("numbers each settings change so clients can order them", async () => {
    const read = async (response: Response) =>
      (await response.json()) as { instanceId: string; revision: number };
    const before = await read(await fetch(`${baseUrl}/api/settings`));
    const after = await read(await putSettings({ interval: 9 }));

    expect(after.instanceId).toBe(before.instanceId);
    expect(after.revision).toBe(before.revision + 1);
  });

  it("rejects invalid updates with a translation key or a plain error", async () => {
    const invalid = await putSettings({ interval: 0 });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({
      error: { key: "validation.intervalOutOfRange" }
    });

    const malformed = await fetch(`${baseUrl}/api/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: "{"
    });
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({ error: "Bad Request" });
  });

  it("keeps the old settings when they cannot be saved", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    // A directory where the temporary file goes makes the write fail.
    mkdirSync(path.join(dir, "settings.json.tmp"));

    expect((await putSettings({ interval: 9 })).status).toBe(500);
    const current = await fetch(`${baseUrl}/api/settings`);
    expect(await current.json()).toMatchObject({ interval: 5, revision: 0 });
    expect(error).toHaveBeenCalled();
  });

  it("uses new weights from the next plate on", async () => {
    const weights = { AR: 0, BO: 100, BR: 0, PY: 0, UY: 0 };
    await putSettings({ weights });
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    timersApi.advance(5000);
    await waitFor(() => received.generate.length === 2);
    expect(received.generate[1]).toMatchObject({ code: "BO" });
  });

  it("answers unknown API routes and missing files with 404", async () => {
    for (const route of ["/api/nope", "/assets/missing.js"]) {
      expect((await fetch(`${baseUrl}${route}`)).status).toBe(404);
    }
  });

  it("serves the built client, falling back to the page for app routes", async () => {
    const clientDir = path.join(dir, "client");
    mkdirSync(clientDir);
    writeFileSync(path.join(clientDir, "index.html"), "<p>page</p>");
    writeFileSync(path.join(clientDir, "app.js"), "script");
    await restart(clientDir);

    const text = async (route: string) =>
      (await fetch(`${baseUrl}${route}`)).text();
    expect(await text("/")).toBe("<p>page</p>");
    expect(await text("/some/route")).toBe("<p>page</p>");
    expect(await text("/app.js")).toBe("script");
  });

  it("says when the client has not been built", async () => {
    await restart(path.join(dir, "missing"));

    expect((await fetch(`${baseUrl}/`)).status).toBe(404);
    expect(logged("warn")).toContain("npm run build");
  });

  it("sends security headers", async () => {
    const { headers } = await fetch(`${baseUrl}/api/settings`);
    expect(headers.get("content-security-policy")).toContain(
      "default-src 'self'"
    );
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("x-powered-by")).toBeNull();
    expect(headers.get("access-control-allow-origin")).toBeNull();
  });
});
