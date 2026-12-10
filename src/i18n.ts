import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import enUSTranslation from "./locales/en-US/translation.json";
import esTranslation from "./locales/es/translation.json";
import ptBRTranslation from "./locales/pt-BR/translation.json";

// The language is a server setting, so it starts from the default until the
// settings arrive. The browser's language is deliberately not used.
export const DEFAULT_LANGUAGE = "pt-BR";

i18next.use(initReactI18next).init({
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: ["pt-BR", "es", "en-US"],
  defaultNS: "translation",
  resources: {
    "pt-BR": { translation: ptBRTranslation },
    es: { translation: esTranslation },
    "en-US": { translation: enUSTranslation }
  }
});

document.documentElement.lang = i18next.language;
i18next.on("languageChanged", language => {
  document.documentElement.lang = language;
});

export default i18next;
