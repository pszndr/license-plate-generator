import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import App from "./App.tsx";
import "./theme.css";
import "./index.css";
import "./i18n.ts";

const container = document.getElementById("app");
if (!container) throw new Error("Missing #app element");

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
