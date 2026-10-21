import { useTranslation } from "react-i18next";

/** The active interface language, typed for the formatters. */
export function useLocale(): "en" | "bn" {
  const { i18n } = useTranslation();
  return i18n.language?.startsWith("bn") ? "bn" : "en";
}
