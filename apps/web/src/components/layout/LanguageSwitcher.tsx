import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import { setLocale, type Locale } from "../../i18n";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { i18n } = useTranslation();
  const [locale, setLocalLocale] = useState<Locale>(i18n.language?.startsWith("bn") ? "bn" : "en");

  useEffect(() => {
    const onChange = (next: string) => setLocalLocale(next.startsWith("bn") ? "bn" : "en");
    i18n.on("languageChanged", onChange);
    return () => {
      i18n.off("languageChanged", onChange);
    };
  }, [i18n]);

  const change = (next: Locale) => {
    setLocale(next);
    setLocalLocale(next);
  };

  return (
    <div
      className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5"
      role="group"
      aria-label="Language"
    >
      {!compact ? <Languages className="ml-1.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" /> : null}
      {(["bn", "en"] as Locale[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => change(code)}
          aria-pressed={locale === code}
          className={`rounded-md px-2.5 py-1 text-[12px] font-semibold transition ${
            locale === code
              ? "bg-brand-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          {code === "bn" ? "বাংলা" : "EN"}
        </button>
      ))}
    </div>
  );
}
