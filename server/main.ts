import path from "node:path";

import { createApp } from "./app.ts";

const PORT = process.env.SERVER_PORT || 2000;
const settingsFile = path.resolve(import.meta.dirname, "../data/settings.json");

const { server } = createApp({ settingsFile });
server.listen(PORT);
