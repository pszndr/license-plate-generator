import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  type Language
} from "../../shared/limits.ts";
import enUSTranslation from "./locales/en-US/translation.json";
import esTranslation from "./locales/es/translation.json";
import ptBRTranslation from "./locales/pt-BR/translation.json";

// Typed so that adding a language without its translations fails to compile.
const resources: Record<Language, { translation: object }> = {
  "pt-BR": { translation: ptBRTranslation },
  es: { translation: esTranslation },
  "en-US": { translation: enUSTranslation }
};

// The language is a server setting, so it starts from the default until the
// settings arrive. The browser's language is deliberately not used.
i18next.use(initReactI18next).init({
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: [...LANGUAGES],
  defaultNS: "translation",
  resources
});

document.documentElement.lang = i18next.language;
i18next.on("languageChanged", language => {
  document.documentElement.lang = language;
});

export default i18next;
