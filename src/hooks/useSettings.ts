import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  fetchSettings,
  SettingsAuthError,
  SettingsValidationError,
  updateSettings,
  type SettingsChanges,
  type SettingsPayload
} from "../api.ts";
import { getSocket } from "../socket.ts";

const TOKEN_KEY = "settingsToken";

function applyChanges(
  settings: SettingsPayload,
  changes: SettingsChanges
): SettingsPayload {
  return {
    ...settings,
    ...changes,
    weights: { ...settings.weights, ...changes.weights }
  };
}

export function useSettings() {
  const { t, i18n } = useTranslation();
  // What the server last reported, and the changes still being saved on top.
  const [confirmed, setConfirmed] = useState<SettingsPayload | null>(null);
  const [pending, setPending] = useState<SettingsChanges[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Lets a slow response detect that a newer broadcast arrived meanwhile.
  const broadcasts = useRef(0);
  const settings = useMemo(
    () => confirmed && pending.reduce(applyChanges, confirmed),
    [confirmed, pending]
  );

  const refresh = useCallback(async () => {
    const seen = broadcasts.current;
    try {
      const next = await fetchSettings();
      if (broadcasts.current === seen) setConfirmed(next);
    } catch (error) {
      console.error(error);
    }
  }, []);

  useEffect(() => {
    // The server broadcasts every change, so each client follows the same settings.
    const socket = getSocket();
    const onSettings = (next: SettingsPayload) => {
      broadcasts.current++;
      setConfirmed(next);
    };
    socket.on("settings", onSettings);
    void refresh();

    return () => {
      socket.off("settings", onSettings);
    };
  }, [refresh]);

  useEffect(() => {
    if (settings?.language && i18n.language !== settings.language) {
      void i18n.changeLanguage(settings.language);
    }
  }, [settings?.language, i18n]);

  const save = useCallback(
    async (changes: SettingsChanges) => {
      setError(null);
      setPending(previous => [...previous, changes]);
      const seen = broadcasts.current;
      try {
        try {
          await updateSettings(
            changes,
            sessionStorage.getItem(TOKEN_KEY) ?? undefined
          );
        } catch (saveError) {
          if (!(saveError instanceof SettingsAuthError)) throw saveError;
          // Ask once; a second rejection is final so a wrong token cannot loop.
          sessionStorage.removeItem(TOKEN_KEY);
          const token = window.prompt(t("settingsTokenPrompt"));
          if (!token) throw saveError;
          sessionStorage.setItem(TOKEN_KEY, token);
          await updateSettings(changes, token);
        }
        // A broadcast since the request started is newer than these changes.
        if (broadcasts.current === seen) {
          setConfirmed(previous => previous && applyChanges(previous, changes));
        }
      } catch (saveError) {
        const generic = t("couldNotSaveSettings", "Could not save settings");
        if (saveError instanceof SettingsAuthError) {
          sessionStorage.removeItem(TOKEN_KEY);
          setError(generic);
        } else {
          setError(
            saveError instanceof SettingsValidationError
              ? t(saveError.issue.key, saveError.issue.values ?? {})
              : saveError instanceof Error
                ? saveError.message
                : generic
          );
        }
        // The server may have applied the change even though the request failed.
        void refresh();
      } finally {
        setPending(previous => previous.filter(other => other !== changes));
      }
    },
    [t, refresh]
  );

  const saveWeights = useCallback(
    (changes: Record<string, number>) => save({ weights: changes }),
    [save]
  );
  const saveLanguage = useCallback(
    (language: string) => save({ language }),
    [save]
  );
  const saveInterval = useCallback(
    (interval: number) => save({ interval }),
    [save]
  );

  const saveClockOnPlateChange = useCallback(
    (clockOnPlateChange: boolean) => save({ clockOnPlateChange }),
    [save]
  );

  return {
    settings,
    error,
    saveWeights,
    saveLanguage,
    saveInterval,
    saveClockOnPlateChange
  };
}
