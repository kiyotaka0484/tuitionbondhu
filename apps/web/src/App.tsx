import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  Building2,
  ClipboardList,
  FileText,
  HeartPulse,
  LayoutDashboard,
  Palette,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { ToastProvider } from "./components/ui/Toast";
import { WorkspaceLayout, type WorkspaceNavItem } from "./components/layout/WorkspaceLayout";
import { PublicLayout } from "./components/layout/PublicLayout";
import { Card, CardBody } from "./components/ui/Card";
import { Button } from "./components/ui/Button";
import { Spinner } from "./components/ui/Feedback";

import { LoginPage, RegisterPage, ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from "./features/auth/AuthPages";
import {
  PortalHomePage,
  CircularListPage,
  CircularDetailPage,
  TutorDirectoryPage,
  AgencyInfoPage,
} from "./features/public/PublicPages";
import { LandingPage } from "./features/public/LandingPage";
import {
  TutorDashboardPage,
  TutorProfilePage,
  TutorApplicationsPage,
  SavedCircularsPage,
  TutorFindCircularsPage,
} from "./features/tutor/TutorPages";
import {
  GuardianDashboardPage,
  GuardianRequestsPage,
  GuardianRequestFormPage,
} from "./features/guardian/GuardianPages";
import { AgencyDashboardPage } from "./features/agency/AgencyDashboardPages";
import { AgencyAnalyticsPage } from "./features/agency/AgencyAnalyticsPage";
import { AgencyCircularsPage, AgencyCircularEditorPage } from "./features/agency/AgencyCircularPages";
import {
  AgencyApplicationsPage,
  AgencyPlacementsPage,
  AgencyFeesPage,
} from "./features/agency/AgencyOperationsPages";
import {
  AgencyTutorsPage,
  AgencyGuardiansPage,
  AgencyStaffPage,
  AgencyBrandingPage,
  AgencyAuditPage,
  AgencyModerationPage,
  AgencyRequestInboxPage,
} from "./features/agency/AgencyAdminPages";
import {
  PlatformOverviewPage,
  PlatformTenantsPage,
  PlatformAccountsPage,
  PlatformReportsPage,
  PlatformAuditPage,
} from "./features/platform/PlatformPages";
import { NotificationsPage, AccountSettingsPage } from "./features/account/AccountPages";
import { canAccessWorkspace, workspacePath, type WorkspaceKind } from "./lib/workspace";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  return <>{children}</>;
}

/** Keeps a deep link from selecting a workspace that does not belong to the signed-in account. */
function RequireWorkspace({ kind, children }: { kind: WorkspaceKind; children: React.ReactNode }) {
  const { memberships, tutorProfile, guardianProfile, isPlatformAdmin, loading } = useAuth();

  if (loading) return <Spinner />;

  const identity = {
    isPlatformAdmin,
    hasAgencyMembership: memberships.length > 0,
    hasTutorProfile: Boolean(tutorProfile),
    hasGuardianProfile: Boolean(guardianProfile),
  };
  if (!canAccessWorkspace(kind, identity)) {
    return <Navigate to={workspacePath(identity)} replace />;
  }

  return <>{children}</>;
}

/**
 * Hides a section the signed in person may not use.
 *
 * This is a convenience only - the server checks every permission again.
 */
function RequirePermission({ permission, children }: { permission: string; children: React.ReactNode }) {
  const { memberships, activeTenantSlug, loading } = useAuth();
  const { t } = useTranslation();

  if (loading) return <Spinner />;

  const membership = memberships.find((entry) => entry.tenant.slug === activeTenantSlug);
  const platformMembership = memberships.find((entry) => entry.role === "PLATFORM_ADMIN");
  const allowed = new Set(membership?.permissions ?? []);
  for (const value of platformMembership?.permissions ?? []) allowed.add(value);

  if (!allowed.has(permission)) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <Card>
          <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
            <ShieldCheck className="h-9 w-9 text-slate-300" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">{t("error.notAuthorisedTitle")}</h2>
            <p className="max-w-sm text-[13px] text-slate-500">{t("error.forbidden")}</p>
          </CardBody>
        </Card>
      </div>
    );
  }
  return <>{children}</>;
}

const agencyNav: WorkspaceNavItem[] = [
  { to: "/workspace/agency", labelKey: "nav.dashboard", icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />, end: true },
  { to: "/workspace/agency/circulars", labelKey: "nav.circularManagement", icon: <FileText className="h-4 w-4" aria-hidden="true" />, permission: "circular.read" },
  { to: "/workspace/agency/applications", labelKey: "nav.pipeline", icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />, permission: "application.read" },
  { to: "/workspace/agency/placements", labelKey: "nav.placements", icon: <UserCheck className="h-4 w-4" aria-hidden="true" />, permission: "placement.read" },
  { to: "/workspace/agency/fees", labelKey: "nav.fees", icon: <Wallet className="h-4 w-4" aria-hidden="true" />, permission: "fee.read" },
  { to: "/workspace/agency/tutors", labelKey: "nav.tutorDirectory", icon: <Users className="h-4 w-4" aria-hidden="true" />, permission: "tutor.read" },
  { to: "/workspace/agency/guardians", labelKey: "nav.guardianDirectory", icon: <UserCog className="h-4 w-4" aria-hidden="true" />, permission: "guardian.read" },
  { to: "/workspace/agency/requests", labelKey: "nav.requests", icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />, permission: "request.read" },
  { to: "/workspace/agency/staff", labelKey: "nav.staff", icon: <Building2 className="h-4 w-4" aria-hidden="true" />, permission: "staff.manage" },
  { to: "/workspace/agency/branding", labelKey: "nav.branding", icon: <Palette className="h-4 w-4" aria-hidden="true" />, permission: "branding.manage" },
  { to: "/workspace/agency/analytics", labelKey: "nav.analytics", icon: <BarChart3 className="h-4 w-4" aria-hidden="true" />, permission: "reports.view" },
  { to: "/workspace/agency/moderation", labelKey: "nav.moderation", icon: <ShieldAlert className="h-4 w-4" aria-hidden="true" />, permission: "audit.view" },
  { to: "/workspace/agency/audit", labelKey: "nav.audit", icon: <ScrollText className="h-4 w-4" aria-hidden="true" />, permission: "audit.view" },
];

const tutorNav: WorkspaceNavItem[] = [
  { to: "/workspace/tutor", labelKey: "nav.dashboard", icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />, end: true },
  { to: "/workspace/tutor/find", labelKey: "tutor.findTuitions", icon: <FileText className="h-4 w-4" aria-hidden="true" /> },
  { to: "/workspace/tutor/applications", labelKey: "nav.applications", icon: <ClipboardList className="h-4 w-4" aria-hidden="true" /> },
  { to: "/workspace/tutor/saved", labelKey: "nav.saved", icon: <ScrollText className="h-4 w-4" aria-hidden="true" /> },
  { to: "/workspace/tutor/profile", labelKey: "nav.profile", icon: <UserCog className="h-4 w-4" aria-hidden="true" /> },
];

const guardianNav: WorkspaceNavItem[] = [
  { to: "/workspace/guardian", labelKey: "nav.dashboard", icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />, end: true },
  { to: "/workspace/guardian/requests", labelKey: "nav.requests", icon: <ClipboardList className="h-4 w-4" aria-hidden="true" /> },
  { to: "/workspace/guardian/requests/new", labelKey: "guardian.newRequest", icon: <FileText className="h-4 w-4" aria-hidden="true" /> },
  { to: "/workspace/guardian/profile", labelKey: "nav.profile", icon: <UserCog className="h-4 w-4" aria-hidden="true" /> },
];

const platformNav: WorkspaceNavItem[] = [
  { to: "/workspace/platform", labelKey: "nav.dashboard", icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />, end: true },
  { to: "/workspace/platform/tenants", labelKey: "nav.tenants", icon: <Building2 className="h-4 w-4" aria-hidden="true" />, permission: "platform.tenants.read" },
  { to: "/workspace/platform/accounts", labelKey: "nav.accounts", icon: <Users className="h-4 w-4" aria-hidden="true" />, permission: "platform.users.suspend" },
  { to: "/workspace/platform/reports", labelKey: "nav.reports", icon: <ShieldAlert className="h-4 w-4" aria-hidden="true" />, permission: "platform.moderation.read" },
  { to: "/workspace/platform/audit", labelKey: "nav.audit", icon: <ScrollText className="h-4 w-4" aria-hidden="true" />, permission: "platform.audit.read" },
  { to: "/workspace/platform/health", labelKey: "nav.health", icon: <HeartPulse className="h-4 w-4" aria-hidden="true" />, permission: "platform.health.read" },
];

function WorkspaceHome() {
  const { user, memberships, isPlatformAdmin, tutorProfile, guardianProfile, loading } = useAuth();

  if (loading) return <Spinner />;

  const destination = workspacePath({
    isPlatformAdmin,
    hasAgencyMembership: memberships.length > 0,
    hasTutorProfile: Boolean(tutorProfile),
    hasGuardianProfile: Boolean(guardianProfile),
  });
  if (destination !== "/workspace") return <Navigate to={destination} replace />;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <Card>
        <CardBody className="flex flex-col gap-3">
          <h1 className="text-xl font-semibold text-slate-900">{user?.fullName}</h1>
          <p className="text-[13px] text-slate-600">
            Your account does not have a tutor profile, a guardian profile or an agency membership yet.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => (window.location.href = "/register")}>
              {t2("common.signUp")}
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function t2(key: string): string {
  const map: Record<string, string> = { "common.signUp": "Create an account" };
  return map[key] ?? key;
}

function StaticPolicyPage({ kind }: { kind: "privacy" | "terms" }) {
  const { t } = useTranslation();
  const isPrivacy = kind === "privacy";
  return (
    <PublicLayout tenant={null}>
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <Card>
          <CardBody className="flex flex-col gap-4">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {isPrivacy ? t("public.privacyTitle") : t("public.termsTitle")}
            </h1>
            <p className="text-[14px] leading-relaxed text-slate-700">{t("app.description")}</p>
            <h2 className="text-[15px] font-semibold text-slate-900">{t("guardian.consent")}</h2>
            <p className="text-[13px] leading-relaxed text-slate-600">{t("guardian.contactNotice")}</p>
            <p className="text-[13px] leading-relaxed text-slate-600">{t("public.noPublicContact")}</p>
            <p className="text-[12px] leading-relaxed text-slate-500">{t("public.languageNote")}</p>
            <p className="text-[12px] leading-relaxed text-slate-500">{t("fee.notPaidNotice")}</p>
          </CardBody>
        </Card>
      </div>
    </PublicLayout>
  );
}

function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-center">
      <ShieldCheck className="h-10 w-10 text-slate-300" aria-hidden="true" />
      <h1 className="text-xl font-semibold text-slate-900">{t("error.notFoundPage")}</h1>
      <p className="max-w-sm text-[13px] text-slate-600">{t("error.notFoundPageBody")}</p>
      <a href="/">
        <Button>{t("error.goHome")}</Button>
      </a>
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/privacy" element={<StaticPolicyPage kind="privacy" />} />
      <Route path="/terms" element={<StaticPolicyPage kind="terms" />} />

      <Route path="/agency/:slug" element={<PortalHomePage />} />
      <Route path="/agency/:slug/circulars" element={<CircularListPage />} />
      <Route path="/agency/:slug/circulars/:id" element={<CircularDetailPage />} />
      <Route path="/agency/:slug/tutors" element={<TutorDirectoryPage />} />
      <Route path="/agency/:slug/about" element={<AgencyInfoPage mode="about" />} />
      <Route path="/agency/:slug/contact" element={<AgencyInfoPage mode="contact" />} />

      <Route
        path="/workspace"
        element={
          <RequireAuth>
            <WorkspaceHome />
          </RequireAuth>
        }
      />
      <Route
        path="/workspace/notifications"
        element={
          <RequireAuth>
            <WorkspaceLayout items={[]} title="Notifications">
              <NotificationsPage />
            </WorkspaceLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/workspace/settings"
        element={
          <RequireAuth>
            <WorkspaceLayout items={[]} title="Account settings">
              <AccountSettingsPage />
            </WorkspaceLayout>
          </RequireAuth>
        }
      />

      <Route
        path="/workspace/tutor/*"
        element={
          <RequireAuth>
            <RequireWorkspace kind="tutor">
              <WorkspaceLayout items={tutorNav} title="Tutor">
                <Routes>
                  <Route index element={<TutorDashboardPage />} />
                  <Route path="find" element={<TutorFindCircularsPage />} />
                  <Route path="applications" element={<TutorApplicationsPage />} />
                  <Route path="saved" element={<SavedCircularsPage />} />
                  <Route path="profile" element={<TutorProfilePage />} />
                </Routes>
              </WorkspaceLayout>
            </RequireWorkspace>
          </RequireAuth>
        }
      />

      <Route
        path="/workspace/guardian/*"
        element={
          <RequireAuth>
            <RequireWorkspace kind="guardian">
              <WorkspaceLayout items={guardianNav} title="Guardian">
                <Routes>
                  <Route index element={<GuardianDashboardPage />} />
                  <Route path="requests" element={<GuardianRequestsPage />} />
                  <Route path="requests/new" element={<GuardianRequestFormPage />} />
                  <Route path="profile" element={<AccountSettingsPage />} />
                </Routes>
              </WorkspaceLayout>
            </RequireWorkspace>
          </RequireAuth>
        }
      />

      <Route
        path="/workspace/agency/*"
        element={
          <RequireAuth>
            <RequireWorkspace kind="agency">
              <WorkspaceLayout items={agencyNav} title="Agency">
                <Routes>
                  <Route index element={<AgencyDashboardPage />} />
                  <Route path="circulars" element={<AgencyCircularsPage />} />
                  <Route path="circulars/new" element={<AgencyCircularEditorPage />} />
                  <Route path="circulars/:id" element={<AgencyCircularEditorPage />} />
                  <Route path="applications" element={<AgencyApplicationsPage />} />
                  <Route path="placements" element={<AgencyPlacementsPage />} />
                  <Route path="fees" element={<RequirePermission permission="fee.read"><AgencyFeesPage /></RequirePermission>} />
                  <Route path="tutors" element={<AgencyTutorsPage />} />
                  <Route path="guardians" element={<AgencyGuardiansPage />} />
                  <Route path="requests" element={<AgencyRequestInboxPage />} />
                  <Route path="staff" element={<RequirePermission permission="staff.manage"><AgencyStaffPage /></RequirePermission>} />
                  <Route path="branding" element={<RequirePermission permission="branding.manage"><AgencyBrandingPage /></RequirePermission>} />
                  <Route path="analytics" element={<AgencyAnalyticsPage />} />
                  <Route path="moderation" element={<RequirePermission permission="audit.view"><AgencyModerationPage /></RequirePermission>} />
                  <Route path="audit" element={<RequirePermission permission="audit.view"><AgencyAuditPage /></RequirePermission>} />
                </Routes>
              </WorkspaceLayout>
            </RequireWorkspace>
          </RequireAuth>
        }
      />

      <Route
        path="/workspace/platform/*"
        element={
          <RequireAuth>
            <RequireWorkspace kind="platform">
              <WorkspaceLayout items={platformNav} title="Platform">
                <Routes>
                  <Route index element={<PlatformOverviewPage />} />
                  <Route path="tenants" element={<RequirePermission permission="platform.tenants.read"><PlatformTenantsPage /></RequirePermission>} />
                  <Route path="accounts" element={<RequirePermission permission="platform.users.suspend"><PlatformAccountsPage /></RequirePermission>} />
                  <Route path="reports" element={<RequirePermission permission="platform.moderation.read"><PlatformReportsPage /></RequirePermission>} />
                  <Route path="audit" element={<PlatformAuditPage />} />
                  <Route path="health" element={<PlatformOverviewPage />} />
                </Routes>
              </WorkspaceLayout>
            </RequireWorkspace>
          </RequireAuth>
        }
      />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  );
}
