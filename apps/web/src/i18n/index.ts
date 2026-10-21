import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { en } from "./en";
import { bn } from "./bn";

export type Locale = "en" | "bn";

const STORAGE_KEY = "tuitionbondhu.locale";

function detectLocale(): Locale {
  if (typeof window === "undefined") return "bn";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "en" || stored === "bn") return stored;
  const browser = window.navigator.language?.toLowerCase() ?? "";
  return browser.startsWith("bn") ? "bn" : "en";
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    bn: { translation: bn },
  },
  lng: detectLocale(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export function setLocale(locale: Locale): void {
  void i18n.changeLanguage(locale);
  if (typeof document !== "undefined") {
    document.documentElement.lang = locale;
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, locale);
  }
}

export function getLocale(): Locale {
  return (i18n.language?.startsWith("bn") ? "bn" : "en") as Locale;
}

export default i18n;
