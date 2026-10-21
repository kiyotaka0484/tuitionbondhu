import { useState, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Menu, X } from "lucide-react";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { BrandMark } from "./BrandMark";
import { Button } from "../ui/Button";
import type { TenantBranding } from "../../lib/types";

export function PublicLayout({
  tenant,
  children,
  activePath,
}: {
  tenant: TenantBranding | null;
  children: ReactNode;
  activePath?: string;
}) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const slug = tenant?.slug ?? "";

  const links = tenant
    ? [
        { to: `/agency/${slug}`, label: t("nav.home"), end: true },
        { to: `/agency/${slug}/circulars`, label: t("nav.circulars") },
        { to: `/agency/${slug}/tutors`, label: t("nav.tutors") },
        { to: `/agency/${slug}/about`, label: t("nav.about") },
        { to: `/agency/${slug}/contact`, label: t("nav.contact") },
      ]
    : [];

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link to={slug ? `/agency/${slug}` : "/"} className="min-w-0">
            <BrandMark
              name={tenant?.portalTitle ?? t("app.name")}
              logoUrl={tenant?.logoUrl}
              primaryColor={tenant?.primaryColor}
            />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive || activePath === link.to
                      ? "bg-brand-50 text-brand-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <Link to="/login" className="hidden sm:block">
              <Button variant="secondary" size="sm">
                {t("common.signIn")}
              </Button>
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 lg:hidden"
              aria-label={menuOpen ? t("nav.closeMenu") : t("nav.menu")}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav className="border-t border-slate-200 bg-white px-4 py-2 lg:hidden" aria-label="Mobile">
            <ul className="flex flex-col">
              {links.map((link) => (
                <li key={link.to}>
                  <NavLink
                    to={link.to}
                    end={link.end}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `block rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive ? "bg-brand-50 text-brand-700" : "text-slate-700 hover:bg-slate-100"
                      }`
                    }
                  >
                    {link.label}
                  </NavLink>
                </li>
              ))}
              <li className="mt-1 border-t border-slate-100 pt-1">
                <Link to="/login" onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-brand-700">
                  {t("common.signIn")}
                </Link>
              </li>
            </ul>
          </nav>
        ) : null}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-6xl px-4 py-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-sm">
              <BrandMark
                name={tenant?.portalTitle ?? t("app.name")}
                logoUrl={tenant?.logoUrl}
                primaryColor={tenant?.primaryColor}
              />
              <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
                {tenant?.portalDescription ?? t("app.description")}
              </p>
            </div>
            <div className="flex flex-col gap-1.5 text-[13px]">
              <Link to="/privacy" className="inline-block py-1 text-slate-600 hover:text-brand-700">
                {t("nav.privacy")}
              </Link>
              <Link to="/terms" className="inline-block py-1 text-slate-600 hover:text-brand-700">
                {t("nav.terms")}
              </Link>
              {tenant ? (
                <a href={`mailto:${tenant.contactEmail}`} className="inline-block py-1 text-slate-600 hover:text-brand-700">
                  {tenant.contactEmail}
                </a>
              ) : null}
            </div>
          </div>
          <p className="mt-6 border-t border-slate-100 pt-4 text-[12px] text-slate-400">
            {t("public.languageNote")}
          </p>
        </div>
      </footer>
    </div>
  );
}
