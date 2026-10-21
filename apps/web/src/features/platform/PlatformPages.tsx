import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, CircleAlert, FileText, HeartPulse, Users } from "lucide-react";
import { api, ApiError, apiGetWithMeta } from "../../lib/api";
import { formatDate } from "../../lib/format";
import type { AbuseReport, AuditLog } from "../../lib/types";
import { useLocale } from "../../hooks/useLocale";
import { Badge, statusTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { EmptyState, ErrorState, Spinner, StatCard } from "../../components/ui/Feedback";
import { Input, Select } from "../../components/ui/Field";
import { useToast } from "../../components/ui/Toast";

type PlatformTenant = {
  id: string;
  slug: string;
  name: string;
  status: string;
  contactEmail: string;
  contactPhone: string;
  createdAt: string;
  _count: { memberships: number; circulars: number; placements: number; fees: number };
};

type PlatformUser = {
  id: string;
  fullName: string;
  email: string;
  accountStatus: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  _count: { sessions: number };
};

type HealthReport = {
  status: string;
  database: string;
  latencyMs: number;
  counts: { users: number; tenants: number; circulars: number; activeSessions: number; openReports: number };
  runtime: { node: string; platform: string; uptimeSeconds: number };
};

export function PlatformOverviewPage() {
  const { t } = useTranslation();

  const healthQuery = useQuery({
    queryKey: ["platform", "health"],
    queryFn: () => api.get<HealthReport>("/platform/health"),
  });

  const health = healthQuery.data;

  return (
    <div className="flex flex-col gap-5">
      {healthQuery.isLoading ? <Spinner label={t("common.loading")} /> : null}
      {healthQuery.isError ? <ErrorState onRetry={() => void healthQuery.refetch()} /> : null}
      {health ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={t("platform.tenantsCount")} value={health.counts.tenants} icon={<Building2 className="h-4 w-4" aria-hidden="true" />} />
            <StatCard label={t("platform.usersCount")} value={health.counts.users} tone="neutral" icon={<Users className="h-4 w-4" aria-hidden="true" />} />
            <StatCard label={t("platform.circularsCount")} value={health.counts.circulars} tone="warning" icon={<FileText className="h-4 w-4" aria-hidden="true" />} />
            <StatCard label={t("platform.openReports")} value={health.counts.openReports} tone="success" icon={<CircleAlert className="h-4 w-4" aria-hidden="true" />} />
          </div>
          <Card>
            <CardHeader title={t("platform.health")} description={t("platform.healthSubtitle")} />
            <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Detail label={t("platform.database")} value={health.database === "ok" ? t("platform.healthy") : t("platform.degraded")} />
              <Detail label="Latency" value={`${health.latencyMs} ms`} />
              <Detail label="Node" value={health.runtime.node} />
              <Detail label="Uptime" value={`${Math.round(health.runtime.uptimeSeconds / 60)} min`} />
            </CardBody>
          </Card>
        </>
      ) : null}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 px-3.5 py-3">
      <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-[14px] text-slate-800">{value}</p>
    </div>
  );
}

export function PlatformTenantsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState("");

  const tenantsQuery = useQuery({
    queryKey: ["platform", "tenants", status],
    queryFn: () => apiGetWithMeta<{ tenants: PlatformTenant[] }>("/platform/tenants", { status: status || undefined, pageSize: 50 }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) => api.patch(`/platform/tenants/${id}/status`, { status: next }),
    onSuccess: () => {
      toast.push(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: ["platform", "tenants"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const tenants = tenantsQuery.data?.data.tenants ?? [];

  return (
    <Card>
      <CardHeader title={t("platform.tenants")} description={t("platform.privilegedNotice")} />
      <CardBody className="flex flex-col gap-3">
        <Select
          label={t("agency.filterStatus")}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          placeholder={t("common.all")}
          options={[
            { value: "ACTIVE", label: t("status.active") },
            { value: "PENDING", label: t("status.pending") },
            { value: "SUSPENDED", label: t("status.suspended") },
          ]}
        />
        {tenantsQuery.isLoading ? <Spinner /> : null}
        {tenantsQuery.isError ? <ErrorState onRetry={() => void tenantsQuery.refetch()} /> : null}
        {tenants.length === 0 ? <EmptyState title={t("empty.title")} body={t("empty.body")} /> : null}
        <div className="flex flex-col gap-2">
          {tenants.map((tenant) => (
            <div key={tenant.id} className="rounded-xl border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-slate-900">{tenant.name}</p>
                  <p className="text-[12px] text-slate-500">
                    /{tenant.slug} · {tenant.contactEmail}
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate-400">
                    {tenant._count.memberships} {t("nav.staff")} · {tenant._count.circulars} {t("nav.circulars")} ·{" "}
                    {tenant._count.placements} {t("nav.placements")} · {formatDate(tenant.createdAt, locale)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Badge tone={statusTone(tenant.status)}>{tenant.status}</Badge>
                  <div className="flex gap-1.5">
                    {tenant.status === "SUSPENDED" ? (
                      <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ id: tenant.id, next: "ACTIVE" })}>
                        {t("platform.reactivate")}
                      </Button>
                    ) : (
                      <Button size="sm" variant="danger" onClick={() => statusMutation.mutate({ id: tenant.id, next: "SUSPENDED" })}>
                        {t("platform.suspend")}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

export function PlatformAccountsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState("");

  const usersQuery = useQuery({
    queryKey: ["platform", "users", status],
    queryFn: () => apiGetWithMeta<{ users: PlatformUser[] }>("/platform/users", { status: status || undefined, pageSize: 50 }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) => api.patch(`/platform/users/${id}/status`, { accountStatus: next }),
    onSuccess: () => {
      toast.push(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: ["platform", "users"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const users = usersQuery.data?.data.users ?? [];

  return (
    <Card>
      <CardHeader title={t("platform.accounts")} description={t("platform.privilegedNotice")} />
      <CardBody className="flex flex-col gap-3">
        <Select
          label={t("agency.filterStatus")}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          placeholder={t("common.all")}
          options={[
            { value: "ACTIVE", label: t("status.active") },
            { value: "PENDING_VERIFICATION", label: t("status.pending") },
            { value: "SUSPENDED", label: t("status.suspended") },
          ]}
        />
        {usersQuery.isLoading ? <Spinner /> : null}
        {usersQuery.isError ? <ErrorState onRetry={() => void usersQuery.refetch()} /> : null}
        {users.length === 0 ? <EmptyState title={t("empty.title")} body={t("empty.body")} /> : null}
        <div className="flex flex-col gap-2">
          {users.map((user) => (
            <div key={user.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium text-slate-800">{user.fullName}</p>
                <p className="truncate text-[12px] text-slate-500">{user.email}</p>
                <p className="text-[12px] text-slate-400">
                  {user.emailVerifiedAt ? t("auth.verifyDone") : t("auth.verifyPending")} · {formatDate(user.createdAt, locale)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={statusTone(user.accountStatus)}>{user.accountStatus}</Badge>
                {user.accountStatus === "SUSPENDED" ? (
                  <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ id: user.id, next: "ACTIVE" })}>
                    {t("platform.reactivate")}
                  </Button>
                ) : (
                  <Button size="sm" variant="danger" onClick={() => statusMutation.mutate({ id: user.id, next: "SUSPENDED" })}>
                    {t("platform.suspendAccount")}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

export function PlatformReportsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState("");

  const reportsQuery = useQuery({
    queryKey: ["platform", "reports"],
    queryFn: () => api.get<{ reports: AbuseReport[] }>("/platform/reports"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/platform/reports/${id}`, { status, resolutionNote: note }),
    onSuccess: () => {
      toast.push(t("common.saved"));
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["platform", "reports"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const reports = reportsQuery.data?.reports ?? [];

  return (
    <Card>
      <CardHeader title={t("platform.reports")} description={t("platform.privilegedNotice")} />
      <CardBody className="flex flex-col gap-3">
        {reportsQuery.isLoading ? <Spinner /> : null}
        {reportsQuery.isError ? <ErrorState onRetry={() => void reportsQuery.refetch()} /> : null}
        {reports.length === 0 ? <EmptyState title={t("empty.title")} body={t("empty.body")} /> : null}
        {reports.map((report) => (
          <div key={report.id} className="rounded-xl border border-slate-200 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-900">{report.reason}</p>
                <p className="text-[12px] text-slate-500">
                  {report.subject} · {report.tenant?.name ?? "—"} · {formatDate(report.createdAt, locale)}
                </p>
                {report.description ? (
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-600">{report.description}</p>
                ) : null}
              </div>
              <Badge tone={statusTone(report.status)}>{report.status}</Badge>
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

export function PlatformAuditPage() {
  const { t } = useTranslation();
  const locale = useLocale();

  const auditQuery = useQuery({
    queryKey: ["platform", "audit"],
    queryFn: () => apiGetWithMeta<{ logs: AuditLog[] }>("/platform/audit", { pageSize: 60 }),
  });

  const logs = auditQuery.data?.data.logs ?? [];

  return (
    <Card>
      <CardHeader title={t("platform.audit")} description={t("platform.privilegedNotice")} />
      <CardBody className="flex flex-col">
        {auditQuery.isLoading ? <Spinner /> : null}
        {auditQuery.isError ? <ErrorState onRetry={() => void auditQuery.refetch()} /> : null}
        {logs.length === 0 ? <EmptyState title={t("empty.title")} body={t("empty.body")} icon={<HeartPulse className="h-5 w-5" aria-hidden="true" />} /> : null}
        {logs.map((log) => (
          <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 last:border-0">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-slate-800">{log.action}</p>
              <p className="text-[12px] text-slate-500">
                {log.entityType} · {log.actor?.fullName ?? "System"} · {log.tenant?.name ?? "Platform"}
              </p>
            </div>
            <span className="shrink-0 text-[12px] text-slate-400">{formatDate(log.createdAt, locale)}</span>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}
