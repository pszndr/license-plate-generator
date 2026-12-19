import { mkdtempSync, rmSync } from "node:fs";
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
    }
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
      "nextPlateAt"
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

  it("tells clients when the next plate is due, on connect and after each plate", async () => {
    await putSettings({ interval: 10 });
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    const [first] = received.nextPlateAt as {
      at: string;
      intervalSeconds: number;
    }[];
    expect(first.intervalSeconds).toBe(10);
    expect(Date.parse(first.at) - Date.now()).toBeGreaterThan(9000);
    expect(Date.parse(first.at) - Date.now()).toBeLessThanOrEqual(10000);

    timersApi.advance(10000);
    await waitFor(() => received.nextPlateAt.length === 2);
    const [, second] = received.nextPlateAt as {
      at: string;
      intervalSeconds: number;
    }[];
    expect(Date.parse(second.at) - Date.now()).toBeGreaterThan(9000);
    expect(Date.parse(second.at) - Date.now()).toBeLessThanOrEqual(10000);
  });

  it("tells clients the new due time when the interval changes", async () => {
    const { client, received } = connectClient();
    client.connect();
    await waitFor(() => snapshotComplete(received));

    expect((await putSettings({ interval: 10 })).status).toBe(200);
    await waitFor(() => received.nextPlateAt.length === 2);
    const [, changed] = received.nextPlateAt as {
      at: string;
      intervalSeconds: number;
    }[];
    expect(changed.intervalSeconds).toBe(10);
    expect(Date.parse(changed.at) - Date.now()).toBeGreaterThan(9000);
    expect(Date.parse(changed.at) - Date.now()).toBeLessThanOrEqual(10000);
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
    expect(received.serverTime).toHaveLength(1);

    timersApi.advance(4000);
    await waitFor(() => received.serverTime.length === 2);
  });
});
