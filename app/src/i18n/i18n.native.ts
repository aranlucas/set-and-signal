import { createInstance } from "i18next";
import english from "./locales/en/translation";

export const i18n = createInstance();

export const ready = i18n.init({
  lng: "en",
  resources: { en: { translation: english } },
  interpolation: { escapeValue: false },
});
