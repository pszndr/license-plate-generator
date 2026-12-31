import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  useLatestPlate,
  type NextPlate,
  type ServerClock
} from "../../entities/plate/useLatestPlate.ts";
import { usePlateHistory } from "../../entities/plate/usePlateHistory.ts";
import type { LatestPlate, PlateHistoryEntry } from "../../shared/api/api.ts";
import { formatServerTime } from "../../shared/lib/serverTime.ts";
import CountdownRing from "../../entities/plate/CountdownRing.tsx";
import Plate from "../../entities/plate/Plate.tsx";
import PlateHistory from "../../entities/plate/PlateHistory.tsx";
import IconButton from "../../shared/ui/IconButton.tsx";
import SettingsDrawer from "../../features/settings/SettingsDrawer.tsx";
import "./PlateViewer.css";

// Set while paused. Each browser keeps its own copy, so pausing never reaches the server.
type Screen = LatestPlate & {
  serverClock: ServerClock;
  history: PlateHistoryEntry[];
  nextPlate: NextPlate | null;
  selectedId?: number;
};

export default function PlateViewer() {
  const { t, i18n } = useTranslation();
  const { plate, country, code, backgroundColor, serverClock, nextPlate } =
    useLatestPlate();
  const { history, newEntryId } = usePlateHistory();
  const [paused, setPaused] = useState<Screen | null>(null);
  // The entry that was newest on resume, so its animation is not replayed.
  const [resumedEntryId, setResumedEntryId] = useState<number | undefined>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  const live: Screen = {
    plate,
    country,
    code,
    backgroundColor,
    serverClock,
    history,
    nextPlate
  };
  const shown = paused ?? live;

  useEffect(() => {
    document.title = shown.plate || t("licensePlateGenerator");
  }, [shown.plate, t]);

  const serverTime =
    shown.serverClock.status === "connected"
      ? formatServerTime(shown.serverClock, i18n.language)
      : t(
          shown.serverClock.status === "connecting"
            ? "connectingToServer"
            : "serverTimeUnavailable"
        );

  const selectEntry = (entry: PlateHistoryEntry) =>
    setPaused({
      plate: entry.plate,
      country: entry.country,
      code: entry.code,
      backgroundColor: entry.backgroundColor,
      serverClock:
        shown.serverClock.status === "connected"
          ? { ...shown.serverClock, instant: entry.generatedAt }
          : shown.serverClock,
      history: shown.history,
      nextPlate: shown.nextPlate,
      selectedId: entry.id
    });

  return (
    <main
      className="plate-viewer"
      style={{ backgroundColor: shown.backgroundColor }}
    >
      <h1 className="visually-hidden">{t("licensePlateGenerator")}</h1>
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
      <Plate plate={shown.plate} country={shown.country} code={shown.code} />
      <div className="plate-viewer-footer">
        <div className="plate-controls">
          <CountdownRing
            nextPlate={shown.nextPlate}
            label={t("nextPlateIn")}
            paused={paused !== null}
          />
          <IconButton
            icon={paused ? "play" : "pause"}
            label={t(paused ? "resumeUpdates" : "pauseUpdates")}
            className="pause-button"
            // There is nothing to freeze until the first plate arrives.
            disabled={!paused && !plate}
            onClick={() => {
              if (paused) setResumedEntryId(newEntryId);
              setPaused(paused ? null : live);
            }}
          />
        </div>
        <PlateHistory
          history={shown.history}
          newEntryId={
            paused || newEntryId === resumedEntryId ? undefined : newEntryId
          }
          selectedId={paused?.selectedId}
          onSelect={selectEntry}
        />
      </div>
    </main>
  );
}
