import http from "node:http";
import path from "node:path";

import express, {
  type ErrorRequestHandler,
  type NextFunction,
  type Request,
  type Response
} from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { Server, type Socket } from "socket.io";

import { isAuthorized } from "./auth.ts";
import { createPlateHistory } from "./history.ts";
import {
  createPlateGenerator,
  plateFormatNames,
  type GeneratedPlate
} from "./plates.ts";
import {
  applySettingsUpdate,
  LANGUAGES,
  loadSettings,
  saveSettings,
  type Settings
} from "./settings.ts";

const API_PREFIX = "/api";
const HISTORY_LIMIT = 20;
const clientDir = path.resolve(import.meta.dirname, "../dist");

type HistoryEntry = GeneratedPlate & { id: number; generatedAt: string };

export type AppTimers = {
  setInterval: (callback: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
};

export function createApp({
  settingsFile,
  timers = {
    setInterval: (callback, ms) => setInterval(callback, ms),
    clearInterval: handle => clearInterval(handle as NodeJS.Timeout)
  }
}: {
  settingsFile: string;
  timers?: AppTimers;
}) {
  let settings: Settings = loadSettings(settingsFile, plateFormatNames);
  let generate = createPlateGenerator(plateFormatNames, settings.weights);

  // Single source of truth: every browser gets the same plate from this process.
  let latestPlate: GeneratedPlate = generate();

  // In memory only: history resets on restart. Ids let clients tell a new plate
  // from a reconnect snapshot.
  const plateHistory = createPlateHistory<HistoryEntry>(HISTORY_LIMIT);
  let nextHistoryId = 1;
  const addToHistory = (plate: GeneratedPlate) => {
    plateHistory.add({
      ...plate,
      id: nextHistoryId++,
      generatedAt: new Date().toISOString()
    });
  };
  addToHistory(latestPlate);

  const app = express();
  app.use(helmet());
  app.use(express.json());
  const server = http.createServer(app);

  // Browsers may only open a socket from the page's own host. Requests without an
  // Origin header (non-browser clients) are allowed.
  const io = new Server(server, {
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      if (!origin) return callback(null, true);
      try {
        callback(null, new URL(origin).host === req.headers.host);
      } catch {
        callback(null, false);
      }
    }
  });

  // The client formats the time in the language each browser displays, so the
  // server only sends the instant and the zone it reads the clock in.
  const serverTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  function serverTime() {
    return { instant: new Date().toISOString(), timeZone: serverTimeZone };
  }

  function settingsPayload() {
    return {
      formats: plateFormatNames,
      languages: LANGUAGES,
      language: settings.language,
      weights: settings.weights,
      interval: settings.interval,
      clockOnPlateChange: settings.clockOnPlateChange
    };
  }

  function sendState(socket: Socket) {
    socket.emit("generate", latestPlate);
    socket.emit("serverTime", serverTime());
    socket.emit("settings", settingsPayload());
    socket.emit("history", plateHistory.all());
    socket.emit("nextPlateAt", nextPlate);
  }

  io.on("connection", socket => {
    // Sends the current plate right away so a new client never waits for the next tick.
    sendState(socket);
    socket.on("requestState", () => sendState(socket));
  });

  const clockTimer = timers.setInterval(() => {
    // With clockOnPlateChange the clock rides along with each plate instead;
    // with no connected browsers there is nobody to send it to.
    if (settings.clockOnPlateChange || io.engine.clientsCount === 0) return;
    io.emit("serverTime", serverTime());
  }, 1000);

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
    message: { error: "Too many settings updates, try again later" }
  });

  const settingsToken = process.env.SETTINGS_TOKEN;

  // Unauthenticated settings updates are allowed only while no token is set.
  function requireSettingsToken(
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    if (!isAuthorized(settingsToken, req.headers.authorization)) {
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
      const result = applySettingsUpdate(settings, req.body, plateFormatNames);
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
      generate = createPlateGenerator(
        plateFormatNames,
        settings.weights,
        latestPlate.plate
      );
      if (intervalChanged) scheduleGeneration();
      io.emit("settings", settingsPayload());
      res.status(200).json(settingsPayload());
    }
  );
  app.use(API_PREFIX, (_req, res) => {
    res.sendStatus(404);
  });

  app.use(express.static(clientDir));
  // SPA fallback so client-side routes survive a reload.
  app.get("/{*path}", (_req, res) => {
    res.sendFile(path.join(clientDir, "index.html"), err => {
      if (err) res.status(404).send("<h1>Not found</h1>");
    });
  });

  // Replaces Express's default handler, which prints stack traces outside production.
  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = (error as { status?: number }).status ?? 500;
    if (status >= 500) console.error(error);
    res.sendStatus(status);
  };
  app.use(errorHandler);

  let generationTimer: unknown;
  // Clients count down to this instant, so they all show the same time left.
  let nextPlate = { at: "", intervalSeconds: 0 };

  function planNextPlate() {
    nextPlate = {
      at: new Date(Date.now() + settings.interval * 1000).toISOString(),
      intervalSeconds: settings.interval
    };
    io.emit("nextPlateAt", nextPlate);
  }

  // Restarts the timer so a new interval takes effect from the moment it is saved.
  function scheduleGeneration() {
    timers.clearInterval(generationTimer);
    generationTimer = timers.setInterval(() => {
      latestPlate = generate();
      addToHistory(latestPlate);
      io.emit("generate", latestPlate);
      io.emit("history", plateHistory.all());
      io.emit("serverTime", serverTime());
      planNextPlate();
    }, settings.interval * 1000);
    planNextPlate();
  }

  scheduleGeneration();

  function close() {
    timers.clearInterval(clockTimer);
    timers.clearInterval(generationTimer);
    void io.close();
  }

  return { app, server, io, close };
}
