import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLatestPlate } from "../hooks/useLatestPlate.ts";
import { formatServerTime } from "../serverTime.ts";
import Plate from "./Plate.tsx";
import SettingsDrawer from "./SettingsDrawer.tsx";
import "./PlateViewer.css";

export default function PlateViewer() {
  const { t, i18n } = useTranslation();
  const { plate, country, code, backgroundColor, serverClock } =
    useLatestPlate();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  useEffect(() => {
    document.title = plate || t("licensePlateGenerator");
  }, [plate, t]);

  const serverTime =
    serverClock.status === "connected"
      ? formatServerTime(serverClock, i18n.language)
      : t(
          serverClock.status === "connecting"
            ? "connectingToServer"
            : "serverTimeUnavailable"
        );

  return (
    <div className="plate-viewer" style={{ backgroundColor }}>
      <div className="server-time">{serverTime}</div>
      <button
        type="button"
        className="settings-button"
        aria-label={t("openSettings")}
        aria-controls="settings-drawer"
        aria-expanded={settingsOpen}
        onClick={() => setSettingsOpen(true)}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>
      <SettingsDrawer open={settingsOpen} onClose={closeSettings} />
      <Plate plate={plate} country={country} code={code} />
    </div>
  );
}
