import http from "node:http";
import path from "node:path";

import express, { type ErrorRequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { Server } from "socket.io";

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

const PORT = process.env.SERVER_PORT || 2000;
const API_PREFIX = "/api";
const clientDir = path.resolve(import.meta.dirname, "../dist");
const settingsFile = path.resolve(import.meta.dirname, "../data/settings.json");

let settings: Settings = loadSettings(settingsFile, plateFormatNames);
let generate = createPlateGenerator(plateFormatNames, settings.weights);

// Single source of truth: every browser gets the same plate from this process.
let latestPlate: GeneratedPlate = generate();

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

io.on("connection", socket => {
  // Sends the current plate right away so a new client never waits for the next tick.
  socket.emit("generate", latestPlate);
  socket.emit("serverTime", serverTime());
  socket.emit("settings", settingsPayload());
});

// With clockOnPlateChange the clock is only sent alongside each new plate.
setInterval(() => {
  if (!settings.clockOnPlateChange) io.emit("serverTime", serverTime());
}, 1000);

app.get(`${API_PREFIX}/latest`, (_req, res) => {
  res.status(200).json({ latestPlate });
});

app.get(`${API_PREFIX}/settings`, (_req, res) => {
  res.status(200).json(settingsPayload());
});

// Partial update: only the fields present in the body change.
// Unauthenticated for now: anyone who can reach the server can change the shared
// settings. Authentication for changing settings will be considered in the future.
const settingsUpdateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many settings updates, try again later" }
});

app.put(`${API_PREFIX}/settings`, settingsUpdateLimiter, (req, res) => {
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
  generate = createPlateGenerator(plateFormatNames, settings.weights);
  if (intervalChanged) scheduleGeneration();
  io.emit("settings", settingsPayload());
  res.status(200).json(settingsPayload());
});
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

let generationTimer: NodeJS.Timeout | undefined;

// Restarts the timer so a new interval takes effect from the moment it is saved.
function scheduleGeneration() {
  clearInterval(generationTimer);
  generationTimer = setInterval(() => {
    latestPlate = generate();
    io.emit("generate", latestPlate);
    io.emit("serverTime", serverTime());
  }, settings.interval * 1000);
}

scheduleGeneration();

server.listen(PORT);
