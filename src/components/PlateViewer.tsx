import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLatestPlate } from "../hooks/useLatestPlate.ts";
import { usePlateHistory } from "../hooks/usePlateHistory.ts";
import { formatServerTime } from "../serverTime.ts";
import Plate from "./Plate.tsx";
import PlateHistory from "./PlateHistory.tsx";
import IconButton from "./IconButton.tsx";
import SettingsDrawer from "./SettingsDrawer.tsx";
import "./PlateViewer.css";

export default function PlateViewer() {
  const { t, i18n } = useTranslation();
  const { plate, country, code, backgroundColor, serverClock } =
    useLatestPlate();
  const { history, newEntryId } = usePlateHistory();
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
      <IconButton
        icon="settings"
        label={t("openSettings")}
        className="settings-button"
        aria-controls="settings-drawer"
        aria-expanded={settingsOpen}
        onClick={() => setSettingsOpen(true)}
      />
      <SettingsDrawer open={settingsOpen} onClose={closeSettings} />
      <Plate plate={plate} country={country} code={code} />
      <PlateHistory history={history} newEntryId={newEntryId} />
    </div>
  );
}
