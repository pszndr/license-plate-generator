import { randomUUID } from "node:crypto";
import http from "node:http";
import path from "node:path";

import express, {
  type ErrorRequestHandler,
  type NextFunction,
  type Request,
  type Response
} from "express";
import { rateLimit, type RateLimitInfo } from "express-rate-limit";
import helmet from "helmet";
import { Server, type Socket } from "socket.io";

import { LANGUAGES } from "../shared/limits.ts";
import type {
  ClientToServerEvents,
  GeneratedPlate,
  NextPlateDue,
  PlateHistoryEntry,
  ServerTime,
  ServerToClientEvents,
  SettingsPayload
} from "../shared/protocol.ts";
import { isAuthorized } from "./auth.ts";
import { createPlateHistory } from "./history.ts";
import { isAllowedHost } from "./hosts.ts";
import { createPlateGenerator, plateFormatNames } from "./plates.ts";
import {
  applySettingsUpdate,
  loadSettings,
  saveSettings,
  type Settings
} from "./settings.ts";

const API_PREFIX = "/api";
const HISTORY_LIMIT = 20;
const STATE_REQUEST_INTERVAL_MS = 1000;
// Clients only send event names, never payloads of any size.
const MAX_SOCKET_MESSAGE_BYTES = 10_000;
const MAX_REPORTED_WARNINGS = 100;
const defaultClientDir = path.resolve(import.meta.dirname, "../dist");

export type AppTimers = {
  setInterval: (callback: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
  now: () => number;
};

export function createApp({
  settingsFile,
  clientDir = defaultClientDir,
  timers = {
    setInterval: (callback, ms) => setInterval(callback, ms),
    clearInterval: handle => clearInterval(handle as NodeJS.Timeout),
    now: Date.now
  }
}: {
  settingsFile: string;
  clientDir?: string;
  timers?: AppTimers;
}) {
  let settings: Settings = loadSettings(settingsFile);
  let generate = createPlateGenerator(plateFormatNames, settings.weights);

  // Single source of truth: every browser gets the same plate from this process.
  let latestPlate: GeneratedPlate = generate();

  // In memory only: history resets on restart. Ids let clients tell a new plate
  // from a reconnect snapshot.
  const plateHistory = createPlateHistory<PlateHistoryEntry>(HISTORY_LIMIT);
  let nextHistoryId = 1;
  const addToHistory = (plate: GeneratedPlate) => {
    plateHistory.add({
      ...plate,
      id: nextHistoryId++,
      generatedAt: new Date().toISOString()
    });
  };
  addToHistory(latestPlate);

  const settingsToken = process.env.SETTINGS_TOKEN;
  const listFromEnv = (value = "") =>
    value
      .split(",")
      .map(item => item.trim())
      .filter(Boolean);
  const allowedHosts = listFromEnv(process.env.ALLOWED_HOSTS);
  const allowedOrigins = listFromEnv(process.env.ALLOWED_ORIGINS).map(
    origin => new URL(origin).origin
  );

  // Anyone can trigger these, so each is reported once and the memory is capped.
  const reported = new Set<string>();
  function warnOnce(message: string): void {
    if (reported.size >= MAX_REPORTED_WARNINGS || reported.has(message)) return;
    reported.add(message);
    console.warn(message);
  }

  // With a token, a rebound page still cannot change anything, so only an open
  // server needs to check which name it was reached by.
  function acceptsHost(host: string | undefined): boolean {
    if (settingsToken || isAllowedHost(host, allowedHosts)) return true;
    warnOnce(
      `Rejected request for host ${JSON.stringify(host)}; add it to ALLOWED_HOSTS if it is yours`
    );
    return false;
  }

  const app = express();
  // Behind a reverse proxy, this makes req.ip the real client, not the proxy.
  const trustProxy = process.env.TRUST_PROXY;
  if (trustProxy) {
    app.set(
      "trust proxy",
      /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy
    );
  }
  // The server speaks plain HTTP on a LAN, so assets must not be upgraded to HTTPS.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { upgradeInsecureRequests: null }
      }
    })
  );
  app.use((req, res, next) => {
    if (acceptsHost(req.headers.host)) return next();
    res
      .status(403)
      .json({ error: "Host not allowed. See ALLOWED_HOSTS in the README." });
  });
  app.use(express.json());
  const server = http.createServer(app);

  // Browsers may only open a socket from the page's own host, or from an origin
  // listed for proxies that rewrite Host. Requests without an Origin header
  // (non-browser clients) are allowed.
  function acceptsOrigin(origin: string | undefined, host?: string): boolean {
    if (!origin) return true;
    try {
      const url = new URL(origin);
      if (url.host === host || allowedOrigins.includes(url.origin)) return true;
    } catch {
      // Not a URL, so it is rejected below.
    }
    warnOnce(
      `Rejected socket from origin ${JSON.stringify(origin)}; add it to ALLOWED_ORIGINS if it is yours`
    );
    return false;
  }

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
    maxHttpBufferSize: MAX_SOCKET_MESSAGE_BYTES,
    allowRequest: (req, callback) => {
      const { host, origin } = req.headers;
      callback(null, acceptsHost(host) && acceptsOrigin(origin, host));
    }
  });

  // The client formats the time in the language each browser displays, so the
  // server only sends the instant and the zone it reads the clock in.
  const serverTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  function serverTime(): ServerTime {
    return { instant: new Date().toISOString(), timeZone: serverTimeZone };
  }

  const instanceId = randomUUID();
  let revision = 0;

  function settingsPayload(): SettingsPayload {
    return {
      instanceId,
      revision,
      formats: plateFormatNames,
      languages: LANGUAGES,
      language: settings.language,
      weights: settings.weights,
      interval: settings.interval,
      clockOnPlateChange: settings.clockOnPlateChange
    };
  }

  function nextPlateDue(): NextPlateDue {
    return {
      remainingMs: Math.max(0, dueAt - timers.now()),
      intervalSeconds: settings.interval
    };
  }

  function sendState(
    socket: Socket<ClientToServerEvents, ServerToClientEvents>
  ) {
    socket.emit("generate", latestPlate);
    socket.emit("serverTime", serverTime());
    socket.emit("settings", settingsPayload());
    socket.emit("history", plateHistory.all());
    socket.emit("nextPlate", nextPlateDue());
  }

  io.on("connection", socket => {
    // Sends the current plate right away so a new client never waits for the next tick.
    sendState(socket);

    // Requests arriving too soon share one delayed reply, so none goes unanswered.
    let lastReply = 0;
    let delayedReply: NodeJS.Timeout | undefined;
    const reply = () => {
      delayedReply = undefined;
      lastReply = Date.now();
      sendState(socket);
    };
    socket.on("requestState", () => {
      if (delayedReply) return;
      const wait = lastReply + STATE_REQUEST_INTERVAL_MS - Date.now();
      if (wait <= 0) reply();
      else delayedReply = setTimeout(reply, wait);
    });
    socket.on("disconnect", () => clearTimeout(delayedReply));
  });

  const clockTimer = timers.setInterval(() => {
    // With clockOnPlateChange the clock rides along with each plate instead;
    // with no connected browsers there is nobody to send it to.
    if (settings.clockOnPlateChange || io.engine.clientsCount === 0) return;
    io.emit("serverTime", serverTime());
  }, 1000);

  app.get(`${API_PREFIX}/health`, (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.get(`${API_PREFIX}/settings`, (_req, res) => {
    res.status(200).json(settingsPayload());
  });

  // Partial update: only the fields present in the body change.
  // Open unless SETTINGS_TOKEN is set, in which case updates need that token.
  const settingsUpdateLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, res, _next, options) => {
      // Logged on the first rejection of each window only.
      const { limit, used } = (req as Request & { rateLimit: RateLimitInfo })
        .rateLimit;
      if (used === limit + 1) console.warn(`Rate limit reached for ${req.ip}`);
      res
        .status(options.statusCode)
        .json({ error: "Too many settings updates, try again later" });
    }
  });

  // Unauthenticated settings updates are allowed only while no token is set.
  function requireSettingsToken(
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    if (!isAuthorized(settingsToken, req.headers.authorization)) {
      console.warn(`Unauthorized settings update from ${req.ip}`);
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    next();
  }

  app.put(
    `${API_PREFIX}/settings`,
    settingsUpdateLimiter,
    requireSettingsToken,
    (req, res) => {
      const result = applySettingsUpdate(settings, req.body);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      try {
        saveSettings(settingsFile, result.settings);
      } catch (error) {
        console.error(`Could not save settings to ${settingsFile}`, error);
        res.status(500).json({ error: "Could not save settings" });
        return;
      }

      const intervalChanged = result.settings.interval !== settings.interval;
      settings = result.settings;
      revision++;
      generate = createPlateGenerator(
        plateFormatNames,
        settings.weights,
        latestPlate.plate
      );
      if (intervalChanged) scheduleGeneration();
      console.log(`Settings updated by ${req.ip}: ${JSON.stringify(settings)}`);
      io.emit("settings", settingsPayload());
      res.status(200).json(settingsPayload());
    }
  );
  app.use(API_PREFIX, (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use(express.static(clientDir));
  // SPA fallback so client-side routes survive a reload.
  app.get("/{*path}", (req, res) => {
    // A missing file must not be answered with the page.
    if (path.extname(req.path)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.sendFile(path.join(clientDir, "index.html"), err => {
      if (!err || res.headersSent) return;
      warnOnce(`Could not serve the client, run npm run build: ${err.message}`);
      res.status(404).send("<h1>Not found</h1>");
    });
  });

  // Replaces Express's default handler, which prints stack traces outside production.
  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = (error as { status?: number }).status ?? 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: http.STATUS_CODES[status] });
  };
  app.use(errorHandler);

  let generationTimer: unknown;
  let lastPlateAt = timers.now();
  let dueAt = lastPlateAt;

  // Counts from the last plate, so changing the interval repeatedly cannot keep
  // postponing the next one.
  function scheduleGeneration() {
    timers.clearInterval(generationTimer);
    dueAt = Math.max(timers.now(), lastPlateAt + settings.interval * 1000);
    generationTimer = timers.setInterval(generateNext, dueAt - timers.now());
    io.emit("nextPlate", nextPlateDue());
  }

  function generateNext() {
    latestPlate = generate();
    lastPlateAt = timers.now();
    addToHistory(latestPlate);
    io.emit("generate", latestPlate);
    io.emit("history", plateHistory.all());
    io.emit("serverTime", serverTime());
    scheduleGeneration();
  }

  scheduleGeneration();

  function close(): Promise<void> {
    timers.clearInterval(clockTimer);
    timers.clearInterval(generationTimer);
    return io.close();
  }

  return { app, server, io, close };
}
