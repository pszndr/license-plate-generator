import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the client runs on Vite and forwards API and websocket
// traffic to the Node server, which is the single source of truth for plates.
const serverTarget = `http://localhost:${process.env.SERVER_PORT || process.env.PORT || 2000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": serverTarget,
      "/socket.io": { target: serverTarget, ws: true }
    }
  }
});
