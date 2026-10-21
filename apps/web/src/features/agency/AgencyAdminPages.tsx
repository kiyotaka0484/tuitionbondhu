import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Mail, Palette, ShieldCheck, UserPlus, Users, XCircle } from "lucide-react";
import { api, ApiError, apiGetWithMeta } from "../../lib/api";
import { formatDate } from "../../lib/format";
import type { AuditLog, TenantBranding } from "../../lib/types";
import { useAuth } from "../../hooks/useAuth";
import { useLocale } from "../../hooks/useLocale";
import { Badge, statusTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { EmptyState, ErrorState, Spinner } from "../../components/ui/Feedback";
import { Checkbox, Input, Select } from "../../components/ui/Field";
import { useToast } from "../../components/ui/Toast";

type AgencyTutor = {
  id: string;
  fullName: string;
  email: string;
  institution: string | null;
  department: string | null;
  degree: string | null;
  preferredSubjects: string[];
  preferredClasses: string[];
  teachingModes: string[];
  verificationStatus: string;
  profileCompletion: number;
  accountStatus: string;
  expectedSalary: string | null;
  applications: number;
  placements: number;
  createdAt: string;
};

type AgencyGuardian = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  relationship: string | null;
  studentCount: number;
  consentStatus: string;
  accountStatus: string;
  requests: number;
  placements: number;
  createdAt: string;
};

export function AgencyTutorsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [query, setQuery] = useState("");

  const tutorsQuery = useQuery({
    queryKey: ["agency", "tutors", query],
    queryFn: () => apiGetWithMeta<{ tutors: AgencyTutor[] }>("/agency/tutors", { q: query || undefined, pageSize: 50 }),
  });

  const verificationMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/agency/tutors/${id}/verification`, { status }),
    onSuccess: () => {
      toast.push(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: ["agency", "tutors"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const tutors = tutorsQuery.data?.data.tutors ?? [];

  return (
    <Card>
      <CardHeader title={t("nav.tutorDirectory")} description={t("agency.tutorDirectorySubtitle")} />
      <CardBody className="flex flex-col gap-3">
        <Input
          label={t("common.search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("public.searchPlaceholder")}
        />
        {tutorsQuery.isLoading ? <Spinner /> : null}
        {tutorsQuery.isError ? <ErrorState onRetry={() => void tutorsQuery.refetch()} /> : null}
        {tutors.length === 0 ? <EmptyState title={t("empty.title")} body={t("empty.body")} /> : null}

        <div className="flex flex-col gap-2">
          {tutors.map((tutor) => (
            <div key={tutor.id} className="rounded-xl border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-slate-900">{tutor.fullName}</p>
                  <p className="mt-0.5 text-[12px] text-slate-500">{tutor.email}</p>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {tutor.institution ?? "—"} {tutor.department ? `· ${tutor.department}` : ""}
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate-400">
                    {tutor.preferredSubjects.join(", ")} · {t("circular.applicationsCount")}: {tutor.applications} ·{" "}
                    {t("circular.placementsCount")}: {tutor.placements}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Badge tone={statusTone(tutor.verificationStatus)}>
                    {tutor.verificationStatus === "VERIFIED" ? t("public.verified") : tutor.verificationStatus === "PENDING" ? t("public.verificationPending") : t("public.notVerified")}
                  </Badge>
                  {tutor.accountStatus === "SUSPENDED" ? (
                    <Badge tone="danger">{t("agency.suspend")}</Badge>
                  ) : null}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => verificationMutation.mutate({ id: tutor.id, status: "VERIFIED" })}
                  icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                >
                  {t("agency.verifyTutor")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => verificationMutation.mutate({ id: tutor.id, status: "REJECTED" })}
                  icon={<XCircle className="h-4 w-4" aria-hidden="true" />}
                >
                  {t("agency.rejectVerification")}
                </Button>
              </div>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-slate-500">{t("tutor.verificationHint")}</p>
      </CardBody>
    </Card>
  );
}

export function AgencyGuardiansPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const [query, setQuery] = useState("");

  const guardiansQuery = useQuery({
    queryKey: ["agency", "guardians", query],
    queryFn: () => apiGetWithMeta<{ guardians: AgencyGuardian[] }>("/agency/guardians", { q: query || undefined, pageSize: 50 }),
  });

  const guardians = guardiansQuery.data?.data.guardians ?? [];

  return (
    <Card>
      <CardHeader title={t("nav.guardianDirectory")} description={t("agency.guardianDirectorySubtitle")} />
      <CardBody className="flex flex-col gap-3">
        <Input
          label={t("common.search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {guardiansQuery.isLoading ? <Spinner /> : null}
        {guardiansQuery.isError ? <ErrorState onRetry={() => void guardiansQuery.refetch()} /> : null}
        {guardians.length === 0 ? <EmptyState title={t("empty.title")} body={t("empty.body")} /> : null}
        <div className="flex flex-col gap-2">
          {guardians.map((guardian) => (
            <div key={guardian.id} className="rounded-xl border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-slate-900">{guardian.fullName}</p>
                  <p className="mt-0.5 text-[12px] text-slate-500">{guardian.email}</p>
                  <p className="mt-0.5 text-[12px] text-slate-400">
                    {guardian.relationship ?? "—"} · {t("agency.totalGuardians")}: {guardian.studentCount} ·{" "}
                    {t("guardian.myRequests")}: {guardian.requests}
                  </p>
                </div>
                <Badge tone={statusTone(guardian.consentStatus)}>{t(statusKeyForConsent(guardian.consentStatus))}</Badge>
              </div>
              <p className="mt-1.5 text-[12px] text-slate-500">
                {t("public.noPublicContact")} · {formatDate(guardian.createdAt, locale)}
              </p>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

function statusKeyForConsent(status: string): string {
  const map: Record<string, string> = {
    GRANTED: "guardian.consentGranted",
    PENDING: "guardian.consentPending",
    WITHDRAWN: "guardian.consentWithdrawn",
  };
  return map[status] ?? status;
}

type StaffMember = {
  id: string;
  role: string;
  status: string;
  permissions: string[];
  user: { id: string; fullName: string; email: string; accountStatus: string; createdAt: string };
};

const GRANTABLE_PERMISSIONS = [
  "circular.create",
  "circular.edit",
  "circular.publish",
  "circular.export",
  "application.review",
  "application.status",
  "match.run",
  "placement.create",
  "placement.update",
  "placement.confirm",
  "fee.update",
  "tutor.verify",
  "tutor.suspend",
  "request.manage",
  "reports.view",
];

export function AgencyStaffPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("AGENCY_STAFF");
  const [permissions, setPermissions] = useState<string[]>([]);
  const [devLink, setDevLink] = useState<string | null>(null);

  const staffQuery = useQuery({
    queryKey: ["agency", "staff"],
    queryFn: () => api.get<{ staff: StaffMember[] }>("/agency/staff"),
  });

  const inviteMutation = useMutation({
    mutationFn: () => api.post<{ devLink?: string }>("/agency/staff", { email, role, permissions }),
    onSuccess: (result) => {
      toast.push(t("common.saved"));
      setEmail("");
      setPermissions([]);
      setDevLink(result.devLink ?? null);
      void queryClient.invalidateQueries({ queryKey: ["agency", "staff"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const removeMutation = useMutation({
    mutationFn: (membershipId: string) => api.delete(`/agency/staff/${membershipId}`),
    onSuccess: () => {
      toast.push(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: ["agency", "staff"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const staff = staffQuery.data?.staff ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title={t("agency.inviteStaff")} description={t("agency.staffSubtitle")} />
        <CardBody>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              inviteMutation.mutate();
            }}
          >
            <Input
              label={t("agency.inviteEmail")}
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Select
              label={t("agency.inviteRole")}
              value={role}
              onChange={(event) => setRole(event.target.value)}
              options={[
                { value: "AGENCY_STAFF", label: t("agency.roleStaff") },
                { value: "AGENCY_OWNER", label: t("agency.roleOwner") },
              ]}
            />
            <div className="sm:col-span-2">
              <p className="text-[13px] font-medium text-slate-700">{t("agency.permissions")}</p>
              <p className="text-[12px] text-slate-500">{t("agency.permissionsHint")}</p>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {GRANTABLE_PERMISSIONS.map((permission) => (
                  <Checkbox
                    key={permission}
                    label={permission}
                    checked={permissions.includes(permission)}
                    onChange={(event) =>
                      setPermissions((current) =>
                        event.target.checked
                          ? [...current, permission]
                          : current.filter((item) => item !== permission),
                      )
                    }
                  />
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" loading={inviteMutation.isPending} icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}>
                {t("agency.inviteStaff")}
              </Button>
              {devLink ? (
                <a
                  href={devLink}
                  className="mt-2 block break-all text-[12px] text-brand-700 hover:underline"
                >
                  {devLink}
                </a>
              ) : null}
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("nav.staff")} />
        <CardBody className="flex flex-col gap-2">
          {staffQuery.isLoading ? <Spinner /> : null}
          {staffQuery.isError ? <ErrorState onRetry={() => void staffQuery.refetch()} /> : null}
          {staff.length === 0 ? <EmptyState title={t("agency.staffEmpty")} body={t("agency.staffEmptyBody")} /> : null}
          {staff.map((member) => (
            <div key={member.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium text-slate-800">{member.user.fullName}</p>
                <p className="truncate text-[12px] text-slate-500">{member.user.email}</p>
                <p className="text-[12px] text-slate-400">
                  {member.role === "AGENCY_OWNER" ? t("agency.roleOwner") : t("agency.roleStaff")} · {member.status}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={member.role === "AGENCY_OWNER" ? "brand" : "neutral"}>
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  {member.role === "AGENCY_OWNER" ? t("agency.roleOwner") : t("agency.roleStaff")}
                </Badge>
                {member.role !== "AGENCY_OWNER" ? (
                  <Button variant="ghost" size="sm" onClick={() => removeMutation.mutate(member.id)}>
                    {t("common.delete")}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}

export function AgencyBrandingPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { activeTenantSlug } = useAuth();
  const [form, setForm] = useState({
    name: "",
    portalTitle: "",
    portalDescription: "",
    primaryColor: "#0f766e",
    secondaryColor: "#f59e0b",
    contactEmail: "",
    contactPhone: "",
    defaultLocale: "bn",
  });

  const settingsQuery = useQuery({
    queryKey: ["agency", "settings", activeTenantSlug],
    queryFn: () => api.get<{ settings: TenantBranding }>("/agency/settings"),
  });

  const branding = settingsQuery.data?.settings;

  const apply = (next: Partial<typeof form>) => {
    if (!branding) return;
    setForm({
      name: branding.name,
      portalTitle: branding.portalTitle,
      portalDescription: branding.portalDescription ?? "",
      primaryColor: branding.primaryColor,
      secondaryColor: branding.secondaryColor,
      contactEmail: branding.contactEmail,
      contactPhone: branding.contactPhone,
      defaultLocale: branding.defaultLocale,
      ...next,
    });
  };

  const saveMutation = useMutation({
    mutationFn: () => api.patch("/agency/settings", form),
    onSuccess: async () => {
      toast.push(t("agency.settingsSaved"));
      await queryClient.invalidateQueries({ queryKey: ["agency", "settings"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  if (settingsQuery.isLoading) return <Spinner label={t("common.loading")} />;
  if (settingsQuery.isError) return <ErrorState onRetry={() => void settingsQuery.refetch()} />;
  if (!branding) return <EmptyState title={t("empty.title")} body={t("empty.body")} />;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title={t("nav.branding")} description={t("agency.brandingSubtitle")} />
        <CardBody>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              saveMutation.mutate();
            }}
          >
            <Input
              label={t("platform.tenantName")}
              value={form.name || branding.name}
              onChange={(event) => apply({ name: event.target.value })}
            />
            <Input
              label={t("agency.portalTitle")}
              value={form.portalTitle || branding.portalTitle}
              onChange={(event) => apply({ portalTitle: event.target.value })}
            />
            <div className="sm:col-span-2">
              <Input
                label={t("agency.portalDescription")}
                value={form.portalDescription || branding.portalDescription || ""}
                onChange={(event) => apply({ portalDescription: event.target.value })}
              />
            </div>
            <div>
              <label htmlFor="primary-color" className="text-[13px] font-medium text-slate-700">
                {t("agency.primaryColor")}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="primary-color"
                  type="color"
                  value={form.primaryColor || branding.primaryColor}
                  onChange={(event) => apply({ primaryColor: event.target.value })}
                  className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300"
                />
                <Input
                  value={form.primaryColor || branding.primaryColor}
                  onChange={(event) => apply({ primaryColor: event.target.value })}
                />
              </div>
            </div>
            <div>
              <label htmlFor="secondary-color" className="text-[13px] font-medium text-slate-700">
                {t("agency.secondaryColor")}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="secondary-color"
                  type="color"
                  value={form.secondaryColor || branding.secondaryColor}
                  onChange={(event) => apply({ secondaryColor: event.target.value })}
                  className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300"
                />
                <Input
                  value={form.secondaryColor || branding.secondaryColor}
                  onChange={(event) => apply({ secondaryColor: event.target.value })}
                />
              </div>
            </div>
            <Input
              label={t("agency.contactEmail")}
              type="email"
              value={form.contactEmail || branding.contactEmail}
              onChange={(event) => apply({ contactEmail: event.target.value })}
            />
            <Input
              label={t("agency.contactPhone")}
              value={form.contactPhone || branding.contactPhone}
              onChange={(event) => apply({ contactPhone: event.target.value })}
            />
            <Select
              label={t("common.language")}
              value={form.defaultLocale || branding.defaultLocale}
              onChange={(event) => apply({ defaultLocale: event.target.value })}
              options={[
                { value: "bn", label: "বাংলা" },
                { value: "en", label: "English" },
              ]}
            />
            <div className="sm:col-span-2">
              <Button type="submit" loading={saveMutation.isPending}>
                {saveMutation.isPending ? t("common.saving") : t("common.save")}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("agency.brandingPreview")} description={t("agency.brandingSubtitle")} />
        <CardBody>
          <div
            className="rounded-xl border border-slate-200 p-4"
            style={{ borderTopColor: form.primaryColor || branding.primaryColor, borderTopWidth: 4 }}
          >
            <p className="text-[15px] font-semibold text-slate-900">
              {form.portalTitle || branding.portalTitle}
            </p>
            <p className="mt-1 text-[13px] text-slate-500">
              {form.portalDescription || branding.portalDescription || ""}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <span
                className="rounded-lg px-3 py-1.5 text-[12px] font-medium text-white"
                style={{ backgroundColor: form.primaryColor || branding.primaryColor }}
              >
                {t("common.signIn")}
              </span>
              <span
                className="rounded-lg px-3 py-1.5 text-[12px] font-medium text-white"
                style={{ backgroundColor: form.secondaryColor || branding.secondaryColor }}
              >
                {t("public.browseCirculars")}
              </span>
            </div>
            {activeTenantSlug ? (
              <a
                href={`/agency/${activeTenantSlug}`}
                className="mt-3 inline-block text-[12px] font-medium text-brand-700 hover:underline"
              >
                {t("common.viewAll")}
              </a>
            ) : null}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

export function AgencyAuditPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const [action, setAction] = useState("");

  const auditQuery = useQuery({
    queryKey: ["agency", "audit", action],
    queryFn: () =>
      apiGetWithMeta<{ logs: AuditLog[] }>("/agency/audit", { action: action || undefined, pageSize: 50 }),
  });

  const logs = auditQuery.data?.data.logs ?? [];

  return (
    <Card>
      <CardHeader title={t("nav.audit")} description={t("agency.auditSubtitle")} />
      <CardBody className="flex flex-col gap-3">
        <Input
          label={t("common.search")}
          value={action}
          onChange={(event) => setAction(event.target.value)}
          placeholder="circular."
        />
        {auditQuery.isLoading ? <Spinner /> : null}
        {auditQuery.isError ? <ErrorState onRetry={() => void auditQuery.refetch()} /> : null}
        {logs.length === 0 ? <EmptyState title={t("agency.auditEmpty")} body={t("empty.body")} /> : null}
        <div className="flex flex-col">
          {logs.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 last:border-0">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-slate-800">{log.action}</p>
                <p className="text-[12px] text-slate-500">
                  {log.entityType}
                  {log.entityId ? ` · ${log.entityId.slice(0, 8)}` : ""} · {log.actor?.fullName ?? "System"}
                </p>
              </div>
              <span className="shrink-0 text-[12px] text-slate-400">{formatDate(log.createdAt, locale)}</span>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

export function AgencyModerationPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState("");

  const reportsQuery = useQuery({
    queryKey: ["agency", "reports"],
    queryFn: () => api.get<{ reports: Array<{ id: string; subject: string; reason: string; description: string | null; status: string; createdAt: string }> }>("/agency/moderation"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/agency/moderation/${id}`, { status, resolutionNote: note }),
    onSuccess: () => {
      toast.push(t("common.saved"));
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["agency", "reports"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const reports = reportsQuery.data?.reports ?? [];

  return (
    <Card>
      <CardHeader title={t("nav.moderation")} description={t("agency.moderationSubtitle")} />
      <CardBody className="flex flex-col gap-3">
        {reportsQuery.isLoading ? <Spinner /> : null}
        {reportsQuery.isError ? <ErrorState onRetry={() => void reportsQuery.refetch()} /> : null}
        {reports.length === 0 ? <EmptyState title={t("agency.moderationEmpty")} body={t("agency.moderationEmptyBody")} /> : null}
        {reports.map((report) => (
          <div key={report.id} className="rounded-xl border border-slate-200 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-900">{report.reason}</p>
                <p className="text-[12px] text-slate-500">
                  {report.subject} · {formatDate(report.createdAt, locale)}
                </p>
                {report.description ? (
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-600">{report.description}</p>
                ) : null}
              </div>
              <Badge tone={statusTone(report.status)}>{t(statusKeyForReport(report.status))}</Badge>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Input
                label={t("platform.resolutionNote")}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="flex-1"
              />
              <Button size="sm" onClick={() => updateMutation.mutate({ id: report.id, status: "RESOLVED" })}>
                {t("platform.resolve")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => updateMutation.mutate({ id: report.id, status: "DISMISSED" })}>
                {t("platform.dismiss")}
              </Button>
            </div>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

function statusKeyForReport(status: string): string {
  const map: Record<string, string> = {
    OPEN: "status.open",
    IN_REVIEW: "status.inReview",
    RESOLVED: "status.resolved",
    DISMISSED: "status.dismissed",
  };
  return map[status] ?? status;
}

export function AgencyRequestInboxPage() {
  const { t } = useTranslation();
  const locale = useLocale();

  const requestsQuery = useQuery({
    queryKey: ["agency", "requests"],
    queryFn: () => api.get<{ requests: Array<{ id: string; referenceCode: string; title: string; classLevel: string; subjects: string[]; district: string; budgetMin: string | null; budgetMax: string | null; status: string; createdAt: string }> }>("/agency/requests"),
  });

  const requests = requestsQuery.data?.requests ?? [];

  return (
    <Card>
      <CardHeader title={t("nav.requests")} description={t("guardian.requestsEmptyBody")} />
      <CardBody className="flex flex-col gap-2">
        {requestsQuery.isLoading ? <Spinner /> : null}
        {requestsQuery.isError ? <ErrorState onRetry={() => void requestsQuery.refetch()} /> : null}
        {requests.length === 0 ? <EmptyState title={t("guardian.requestsEmpty")} body={t("guardian.requestsEmptyBody")} icon={<Users className="h-5 w-5" aria-hidden="true" />} /> : null}
        {requests.map((request) => (
          <div key={request.id} className="rounded-xl border border-slate-200 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-slate-900">{request.title}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">
                  {request.referenceCode} · {request.classLevel} · {request.subjects.join(", ")} · {request.district}
                </p>
              </div>
              <Badge tone={statusTone(request.status)}>{request.status}</Badge>
            </div>
            <p className="mt-1 text-[12px] text-slate-400">{formatDate(request.createdAt, locale)}</p>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

export function AgencyMailHint() {
  return (
    <p className="flex items-center gap-1.5 text-[12px] text-slate-500">
      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
      Invitations are delivered by email. When no mail provider is configured the link is shown here instead.
    </p>
  );
}

export function AgencyPaletteHint() {
  return (
    <p className="flex items-center gap-1.5 text-[12px] text-slate-500">
      <Palette className="h-3.5 w-3.5" aria-hidden="true" />
      The portal preview shows the colours the public portal will use.
    </p>
  );
}
