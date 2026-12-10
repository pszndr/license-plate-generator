# License Plate Generator

A simple generator for random license plates. Formats currently supported:

- All from [Mercosur/Mercosul](https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_the_Mercosur)

A single Node.js app serves the React client and generates a plate every X seconds (set in the settings, default is 5), picking one of the selected formats (default is to use all supported). The plate is generated once on the server and pushed to every connected browser over a websocket, so all devices see the same plate.

It also has a GET endpoint (`/api/latest`) so the current value can be retrieved instantly without waiting for the next websocket event.

### Settings

The gear icon in the top-right corner opens a settings drawer. It has a language selector (Português (Brasil), Español, or English (US); default Português (Brasil)), an update frequency slider (1–60 seconds, default 5) that sets how often a new plate is generated, a checkbox that limits clock updates to new plates (on by default, so the clock only changes when a new plate is shown; when off it updates every second), and a probability weight for each plate format (0–100, default 100). A format's chance of being picked is its weight divided by the sum of all weights; a weight of 0 disables that format. At least one format must have a weight above 0.

Settings are owned by the server, so every connected browser sees the same values and changes apply to all of them immediately. They are saved to `data/settings.json` and restored on restart. If that file is missing or invalid, the defaults are used.

The interface text and the clock use the chosen language. Translations live in `src/locales/<language>/translation.json`; i18next is configured in `src/i18n.ts`.

- `GET /api/settings`: returns `{ formats, languages, language, weights, interval, clockOnPlateChange }`.
- `PUT /api/settings`: body may include `"language"` (one of `languages`), `"weights"`, `"interval"` (an integer from 1 to 60), and/or `"clockOnPlateChange"` (a boolean), e.g. `{ "language": "es", "interval": 10, "clockOnPlateChange": false, "weights": { "AR": 50, ... } }`. Returns the updated settings, or `400` for an invalid update. Updates are limited to 30 per minute per IP (`429` when exceeded).

**Security note:** `PUT /api/settings` is currently unauthenticated, so anyone who can reach the server can change the shared settings. Authentication for changing settings will be considered in the future.

Each new plate gets a random pastel background in each browser. The clock in
the top-left corner displays the server's local date and time, including its
time zone, formatted in the selected language, and updates every second unless the clock option above is on.

## Setup

Requires Node.js 26 or newer (TypeScript files run natively).

```
npm install
```

### Run in development

Starts the Node server (with live-reloading) and the Vite dev server on http://localhost:5173:

```
npm run dev
```

### Run in production

Builds the client into `dist/`, then starts the server, which serves both the client and the API on http://localhost:2000:

```
npm run build
npm start
```

The server takes no command-line options; the update frequency and format weights are set in the settings drawer.

The port can be changed with the `SERVER_PORT` environment variable.

### Run tests

```
npm test
```

### Typecheck and lint

```
npm run typecheck
npm run lint
```
