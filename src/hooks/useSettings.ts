import { useCallback, useEffect, useState } from "react";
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

export function useSettings() {
  const { t, i18n } = useTranslation();
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    // The server broadcasts every change, so each client follows the same settings.
    const socket = getSocket();
    const onSettings = (next: SettingsPayload) => {
      if (active) setSettings(next);
    };
    socket.on("settings", onSettings);
    fetchSettings()
      .then(next => {
        if (active) setSettings(next);
      })
      .catch(error => console.error(error));

    return () => {
      active = false;
      socket.off("settings", onSettings);
    };
  }, []);

  useEffect(() => {
    if (settings?.language && i18n.language !== settings.language) {
      void i18n.changeLanguage(settings.language);
    }
  }, [settings?.language, i18n]);

  const save = useCallback(
    async (changes: SettingsChanges) => {
      setError(null);
      setSettings(previous => {
        if (!previous) return previous;
        return {
          ...previous,
          ...(changes.language !== undefined && { language: changes.language }),
          ...(changes.interval !== undefined && { interval: changes.interval }),
          ...(changes.clockOnPlateChange !== undefined && {
            clockOnPlateChange: changes.clockOnPlateChange
          }),
          ...(changes.weights !== undefined && {
            weights: { ...previous.weights, ...changes.weights }
          })
        };
      });
      // Reverts the optimistic change to whatever the server actually has.
      const revert = () =>
        fetchSettings()
          .then(setSettings)
          .catch(error => console.error(error));
      const failSaving = () => {
        setError(t("couldNotSaveSettings", "Could not save settings"));
        revert();
      };
      try {
        await updateSettings(
          changes,
          sessionStorage.getItem(TOKEN_KEY) ?? undefined
        );
      } catch (saveError) {
        if (saveError instanceof SettingsAuthError) {
          // Ask once; a second rejection is final so a wrong token cannot loop.
          sessionStorage.removeItem(TOKEN_KEY);
          const token = window.prompt(t("settingsTokenPrompt"));
          if (!token) return failSaving();
          sessionStorage.setItem(TOKEN_KEY, token);
          try {
            await updateSettings(changes, token);
          } catch {
            sessionStorage.removeItem(TOKEN_KEY);
            failSaving();
          }
          return;
        }
        setError(
          saveError instanceof SettingsValidationError
            ? t(saveError.issue.key, saveError.issue.values ?? {})
            : saveError instanceof Error
              ? saveError.message
              : t("couldNotSaveSettings", "Could not save settings")
        );
        revert();
      }
    },
    [t]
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
