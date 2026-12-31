import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Language } from "../../../shared/limits.ts";
import type { ValidationError } from "../../../shared/protocol.ts";
import {
  fetchSettings,
  SettingsAuthError,
  SettingsRequestError,
  SettingsValidationError,
  updateSettings,
  type SettingsChanges,
  type SettingsPayload
} from "../../shared/api/api.ts";
import { getSocket } from "../../shared/api/socket.ts";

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

// Broadcasts and responses arrive in any order, so an older revision from the
// same server never replaces a newer one.
function latest(
  current: SettingsPayload | null,
  next: SettingsPayload
): SettingsPayload {
  return current &&
    current.instanceId === next.instanceId &&
    current.revision > next.revision
    ? current
    : next;
}

function describeError(error: unknown): ValidationError {
  if (error instanceof SettingsValidationError) return error.issue;
  if (error instanceof SettingsRequestError && error.status === 429) {
    return { key: "tooManySettingsUpdates" };
  }
  if (
    error instanceof SettingsRequestError ||
    error instanceof SettingsAuthError
  ) {
    return { key: "couldNotSaveSettings" };
  }
  return { key: "serverUnreachable" };
}

export function useSettings() {
  const { t, i18n } = useTranslation();
  // What the server last reported, and the changes still being saved on top.
  const [confirmed, setConfirmed] = useState<SettingsPayload | null>(null);
  const [pending, setPending] = useState<SettingsChanges[]>([]);
  // Kept untranslated so it follows a later language change.
  const [error, setError] = useState<ValidationError | null>(null);
  // Saves run one after another so the server applies them in the order made.
  const queue = useRef(Promise.resolve());
  const settings = useMemo(
    () => confirmed && pending.reduce(applyChanges, confirmed),
    [confirmed, pending]
  );

  const accept = useCallback((next: SettingsPayload) => {
    setConfirmed(current => latest(current, next));
  }, []);

  const refresh = useCallback(async () => {
    try {
      accept(await fetchSettings());
    } catch (error) {
      console.error(error);
    }
  }, [accept]);

  useEffect(() => {
    // The server broadcasts every change, so each client follows the same settings.
    const socket = getSocket();
    socket.on("settings", accept);
    void refresh();

    return () => {
      socket.off("settings", accept);
    };
  }, [accept, refresh]);

  useEffect(() => {
    if (settings?.language && i18n.language !== settings.language) {
      void i18n.changeLanguage(settings.language);
    }
  }, [settings?.language, i18n]);

  const send = useCallback(
    async (changes: SettingsChanges) => {
      try {
        return await updateSettings(
          changes,
          sessionStorage.getItem(TOKEN_KEY) ?? undefined
        );
      } catch (error) {
        if (!(error instanceof SettingsAuthError)) throw error;
        // Ask once; a second rejection is final so a wrong token cannot loop.
        sessionStorage.removeItem(TOKEN_KEY);
        const token = window.prompt(t("settingsTokenPrompt"));
        if (!token) throw error;
        sessionStorage.setItem(TOKEN_KEY, token);
        return await updateSettings(changes, token);
      }
    },
    [t]
  );

  const save = useCallback(
    (changes: SettingsChanges) => {
      setError(null);
      setPending(previous => [...previous, changes]);
      queue.current = queue.current.then(async () => {
        try {
          accept(await send(changes));
        } catch (saveError) {
          if (saveError instanceof SettingsAuthError) {
            sessionStorage.removeItem(TOKEN_KEY);
          }
          setError(describeError(saveError));
          // The server may have applied the change even though the request failed.
          void refresh();
        } finally {
          setPending(previous => previous.filter(other => other !== changes));
        }
      });
      return queue.current;
    },
    [accept, send, refresh]
  );

  const saveWeights = useCallback(
    (changes: Record<string, number>) => save({ weights: changes }),
    [save]
  );
  const saveLanguage = useCallback(
    (language: Language) => save({ language }),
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
    error: error && t(error.key, error.values ?? {}),
    saveWeights,
    saveLanguage,
    saveInterval,
    saveClockOnPlateChange
  };
}
