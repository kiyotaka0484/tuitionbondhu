import { useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Bell, LogOut, Menu, ShieldCheck, X } from "lucide-react";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { BrandMark } from "./BrandMark";
import { Button } from "../ui/Button";
import { useAuth } from "../../hooks/useAuth";
import type { TenantBranding } from "../../lib/types";

export type WorkspaceNavItem = {
  to: string;
  labelKey: string;
  icon: ReactNode;
  end?: boolean;
  /** Permission required to see and open this section. */
  permission?: string;
};

export function WorkspaceLayout({
  items,
  branding,
  title,
  children,
  aside,
}: {
  items: WorkspaceNavItem[];
  branding?: TenantBranding | null;
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  const { t } = useTranslation();
  const { user, logout, activeTenantSlug, setActiveTenant, memberships } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const membership = memberships.find((entry) => entry.tenant.slug === activeTenantSlug) ?? null;
  const allowed = new Set(membership?.permissions ?? []);
  // A platform administrator reaches the platform sections through the
  // platform membership, which carries the platform permissions.
  const platformMembership = memberships.find((entry) => entry.role === "PLATFORM_ADMIN");
  for (const permission of platformMembership?.permissions ?? []) allowed.add(permission);
  const visibleItems = items.filter((item) => !item.permission || allowed.has(item.permission));

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 lg:hidden"
              aria-label={menuOpen ? t("nav.closeMenu") : t("nav.menu")}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
            <Link to="/" className="min-w-0">
              <BrandMark name={branding?.portalTitle ?? title} logoUrl={branding?.logoUrl} primaryColor={branding?.primaryColor} />
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <Link to="/workspace/notifications" className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100">
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
              <span className="sr-only">{t("nav.notifications")}</span>
            </Link>
            {user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <span className="max-w-40 truncate text-[13px] text-slate-600">{user.fullName}</span>
                <Button variant="ghost" size="sm" onClick={handleLogout} icon={<LogOut className="h-4 w-4" aria-hidden="true" />}>
                  {t("common.signOut")}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl gap-6 px-4 py-5">
        <aside className="hidden w-60 shrink-0 lg:block">
          <nav className="sticky top-20 flex flex-col gap-1" aria-label="Workspace">
            {visibleItems.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                {item.icon}
                {t(item.labelKey)}
              </NavLink>
            ))}
            {memberships.length > 1 ? (
              <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[12px] font-medium uppercase tracking-wide text-slate-500">
                  {t("nav.switchAgency")}
                </p>
                <div className="mt-2 flex flex-col gap-1">
                  {memberships.map((membership) => (
                    <button
                      key={membership.id}
                      type="button"
                      onClick={() => setActiveTenant(membership.tenant.slug)}
                      className={`rounded-lg px-2 py-1.5 text-left text-[13px] transition ${
                        membership.tenant.slug === activeTenantSlug
                          ? "bg-brand-50 text-brand-700"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {membership.tenant.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </nav>
        </aside>

        {menuOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMenuOpen(false)} />
            <nav
              className="absolute inset-y-0 left-0 flex w-72 flex-col gap-1 overflow-y-auto bg-white p-4 shadow-xl"
              aria-label="Workspace"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">{title}</span>
                <button type="button" onClick={() => setMenuOpen(false)} className="rounded-lg p-1.5 text-slate-500">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {visibleItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMenuOpen(false)}
                  className={navClass}
                >
                  {item.icon}
                  {t(item.labelKey)}
                </NavLink>
              ))}
              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-2 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  {t("common.signOut")}
                </button>
              ) : null}
            </nav>
          </div>
        ) : null}

        <div className="min-w-0 flex-1">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
            {aside}
          </div>
          {children}
        </div>
      </div>

      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-[12px] text-slate-500">
          <span>{t("app.name")}</span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {t("platform.privilegedNotice")}
          </span>
        </div>
      </footer>
    </div>
  );
}
