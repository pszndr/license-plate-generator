# Copilot instructions

A web license plate generator (Mercosur formats). One Node process serves the React client and generates a plate on a timer, pushing it to every browser over socket.io. Read `README.md` for product behavior.

## Commands

Requires Node.js 26+ (`.ts` files run natively; imports use `.ts` extensions).

- `npm run dev`: server (`node --watch server/main.ts`, port 2000) and Vite (port 5173) together. Vite proxies `/api` and `/socket.io` to the server.
- `npm run build`: `tsc -b` then `vite build` into `dist/`. `npm start` runs the server, which serves `dist/` on port 2000.
- `npm test`: `vitest run`, all tests.
- Single file: `npx vitest run server/plates.test.ts`
- Single test: `npx vitest run server/plates.test.ts -t "never picks a format with a weight of 0"`
- `npm run typecheck`: `tsc -b`, covers client and server.
- `npm run lint`: `oxlint` and `prettier --check .`. Fix formatting with `npx prettier --write <files>`.

## Architecture

The server owns all state. Browsers are thin views.

- `server/main.ts` only reads the port and settings path, calls `createApp`, and listens.
- `server/app.ts` (`createApp({ settingsFile, timers? })`) is the backend: Express 5 with helmet, socket.io, and the state (`settings`, `latestPlate`, plate history, next due time). Tests inject `timers` to drive generation. A `setInterval`, rescheduled by `scheduleGeneration()` when the interval changes, generates each plate; a weight change only rebuilds the generator. Every browser shows the same plate.
- Socket events from the server: `generate` (plate), `serverTime` (`{ instant, timeZone }`), `settings` (full payload, on every change), `history` (the 20 newest plates, newest first), `nextPlateAt` (`{ at, intervalSeconds }`). A new socket gets all five, and can ask again with `requestState`. The clock is sent every second unless `clockOnPlateChange` is on.
- REST: `GET|PUT /api/settings`. `PUT` is a partial update; it is rate limited, checks `SETTINGS_TOKEN` (`server/auth.ts`), validates, saves, rebuilds the generator, and broadcasts `settings`.
- `server/plates.ts` (`createPlateGenerator`) picks a format by weight and generates text via `randexp` from the regex in `server/PlateFormats.ts`. Formats with weight 0 are excluded, and a duplicate guard avoids repeating the previous plate.
- `server/history.ts` is a capped in-memory list.
- `server/settings.ts` holds validation (`applySettingsUpdate`, `applyWeightsUpdate`), load and save. Settings persist to `data/settings.json` (gitignored). `saveSettings` writes a `.tmp` file and renames it, and is synchronous on purpose so writes happen in order.
- Client: `src/api.ts` has fetch helpers and types. `src/socket.ts` exposes one shared socket via `getSocket()`. Hooks in `src/hooks/` (`useLatestPlate`, `usePlateHistory`, `useSettings`) subscribe and unsubscribe listeners and never disconnect.
- Client state: `useSettings` shows the last server-confirmed settings with in-flight changes layered on top; a response older than the latest broadcast is ignored. `PlateViewer` is live, or paused on a frozen snapshot (with `selectedId` when viewing a history entry); pausing is local to the browser.
- Client components: `src/App.tsx` routes to `pages/Home.tsx`, which renders `components/PlateViewer.tsx`. `SettingsDrawer.tsx` holds the settings UI and stays mounted while closed, which is how the server's language gets applied.

## Conventions

- **Validation errors are translation keys.** The server returns `{ error: { key, values } }` (keys under `validation.*` in the locale files). The client translates them with `t(key, values)`. Do not send English error text from the server. Plain string errors are only used for non-validation failures.
- **Locales must stay in sync.** Every key must exist in all three of `src/locales/pt-BR`, `es`, and `en-US`. `i18next.config.ts` lists the languages and extraction paths. The default language is `pt-BR`, and the browser language is deliberately ignored. The language is a server setting.
- **Some constants are duplicated across server and client.** The language list and `DEFAULT_LANGUAGE` appear in `server/settings.ts` and `src/i18n.ts`. Weight and interval limits (`0–100`, `1–60`) appear in `server/settings.ts` and `SettingsDrawer.tsx`. Update every copy when a limit or language changes.
- **Adding a plate format:** add an entry to `server/PlateFormats.ts` (country name and regex with `/g` flag), add `public/flags/<CODE>.svg`, and add tests in `server/plates.test.ts`. The client builds its weight sliders from the server's `formats` list, so no client change is needed.
- **Tests:** server tests are `server/*.test.ts`. Client tests are co-located as `src/components/*.test.tsx` and `src/hooks/*.test.tsx`, and need the `// @vitest-environment jsdom` pragma on the first line. There is no vitest config file. Tests use `vi.spyOn(Math, "random")` to control generation.
- **Commits follow [Conventional Commits](https://www.conventionalcommits.org/):** `<type>(<optional scope>): <description>`, with a lowercase imperative description and no trailing period. Use types such as `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build`, and `ci`. Mark breaking changes with `!` after the type or scope, or with a `BREAKING CHANGE:` footer. Example: `feat(settings): add clock toggle for plate changes`.
- **Formatting:** Prettier with semicolons, double quotes, no trailing commas, and `arrowParens: "avoid"`. Lint runs `oxlint`, not ESLint.
- **Comments are sparse.** They explain non-obvious intent, such as why the settings are server-owned or why the slider commits on release.
