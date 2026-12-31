import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import {
  SettingsAuthError,
  updateSettings,
  type SettingsChanges
} from "../../shared/api/api.ts";

const TOKEN_KEY = "settingsToken";

export function clearSettingsToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

// Sends the changes with the token stored for this session. On 401 it drops
// the stored token, asks once and retries with the answer; the retry result
// is returned as-is, so a second rejection stays final and a wrong token
// cannot loop.
export function useSettingsToken() {
  const { t } = useTranslation();

  return useCallback(
    async (changes: SettingsChanges) => {
      try {
        return await updateSettings(
          changes,
          sessionStorage.getItem(TOKEN_KEY) ?? undefined
        );
      } catch (error) {
        if (!(error instanceof SettingsAuthError)) throw error;
        clearSettingsToken();
        const token = window.prompt(t("settingsTokenPrompt"));
        if (!token) throw error;
        sessionStorage.setItem(TOKEN_KEY, token);
        return await updateSettings(changes, token);
      }
    },
    [t]
  );
}
