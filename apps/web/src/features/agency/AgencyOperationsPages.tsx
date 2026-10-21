import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Plus, TrendingUp, UserCheck, Wallet } from "lucide-react";
import { api, ApiError, apiGetWithMeta } from "../../lib/api";
import { formatDate, formatMoney, statusKey } from "../../lib/format";
import type { Application, Fee, Placement } from "../../lib/types";
import { useLocale } from "../../hooks/useLocale";
import { Badge, statusTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { EmptyState, ErrorState, Spinner, StatCard } from "../../components/ui/Feedback";
import { Input, Select, Textarea } from "../../components/ui/Field";
import { Pagination } from "../../components/ui/Pagination";
import { useToast } from "../../components/ui/Toast";

export function AgencyApplicationsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<Application | null>(null);

  const listQuery = useQuery({
    queryKey: ["agency", "applications", status, page],
    queryFn: () =>
      apiGetWithMeta<{ applications: Application[]; statusCounts: Record<string, number> }>("/agency/applications", {
        status: status || undefined,
        page,
        pageSize: 20,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ applicationId, next, reason }: { applicationId: string; next: string; reason?: string }) =>
      api.patch(`/agency/applications/${applicationId}/status`, { status: next, note: reason }),
    onSuccess: () => {
      toast.push(t("application.statusChanged"));
      setSelected(null);
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["agency", "applications"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const counts = listQuery.data?.data.statusCounts ?? {};
  const applications = listQuery.data?.data.applications ?? [];

  return (
    <>
      <Card>
        <CardHeader title={t("nav.pipeline")} description={t("agency.circularsSubtitle")} />
        <CardBody className="flex flex-col gap-3">
          <Select
            label={t("agency.filterStatus")}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            placeholder={t("common.all")}
            options={[
              { value: "SUBMITTED", label: `${t("status.submitted")} (${counts.SUBMITTED ?? 0})` },
              { value: "UNDER_REVIEW", label: `${t("status.underReview")} (${counts.UNDER_REVIEW ?? 0})` },
              { value: "SHORTLISTED", label: `${t("status.shortlisted")} (${counts.SHORTLISTED ?? 0})` },
              { value: "GUARDIAN_REVIEW", label: `${t("status.guardianReview")} (${counts.GUARDIAN_REVIEW ?? 0})` },
              { value: "SELECTED", label: `${t("status.selected")} (${counts.SELECTED ?? 0})` },
              { value: "PLACEMENT_CONFIRMED", label: `${t("status.placementConfirmed")} (${counts.PLACEMENT_CONFIRMED ?? 0})` },
              { value: "REJECTED", label: `${t("status.rejected")} (${counts.REJECTED ?? 0})` },
            ]}
          />

          {listQuery.isLoading ? <Spinner /> : null}
          {listQuery.isError ? <ErrorState onRetry={() => void listQuery.refetch()} /> : null}
          {applications.length === 0 ? <EmptyState title={t("application.empty")} body={t("application.emptyBody")} /> : null}

          <div className="flex flex-col gap-2">
            {applications.map((application) => (
              <button
                key={application.id}
                type="button"
                data-testid="application-row"
                onClick={() => setSelected(application)}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-3 text-left transition hover:border-brand-300"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium text-slate-800">
                    {application.tutorProfile.fullName}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] text-slate-500">
                    {application.circular.referenceCode} · {application.circular.title} ·{" "}
                    {formatMoney(application.circular.salaryAmount, locale)}
                  </p>
                </div>
                <Badge tone={statusTone(application.status)} data-testid="status-badge">
                  {t(statusKey(application.status))}
                </Badge>
              </button>
            ))}
          </div>
        </CardBody>
        {listQuery.data?.meta ? (
          <Pagination
            page={listQuery.data.meta.page}
            totalPages={listQuery.data.meta.totalPages}
            total={listQuery.data.meta.total}
            onChange={setPage}
            label={t("application.list")}
          />
        ) : null}
      </Card>

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? selected.tutorProfile.fullName : ""}
        description={selected?.circular.title}
        footer={
          <>
            {selected && ["SUBMITTED", "UNDER_REVIEW"].includes(selected.status) ? (
              <Button
                variant="secondary"
                onClick={() => statusMutation.mutate({ applicationId: selected.id, next: "SHORTLISTED", reason: note })}
              >
                {t("application.shortlist")}
              </Button>
            ) : null}
            {selected && selected.status !== "REJECTED" ? (
              <Button
                variant="danger"
                onClick={() => statusMutation.mutate({ applicationId: selected.id, next: "REJECTED", reason: note })}
              >
                {t("application.reject")}
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => setSelected(null)}>
              {t("common.close")}
            </Button>
          </>
        }
      >
        {selected ? (
          <div className="flex flex-col gap-3 text-[13px] text-slate-700">
            <p>
              <span className="font-medium text-slate-900">{t("application.tutor")}:</span>{" "}
              {selected.tutorProfile.fullName}
              {selected.tutorProfile.institution ? ` · ${selected.tutorProfile.institution}` : ""}
            </p>
            <p>
              <span className="font-medium text-slate-900">{t("application.appliedOn")}:</span>{" "}
              {formatDate(selected.createdAt, locale)}
            </p>
            {selected.coverMessage ? (
              <p className="rounded-lg bg-slate-50 px-3 py-2 leading-relaxed">{selected.coverMessage}</p>
            ) : null}
            <Textarea
              label={t("application.note")}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        ) : null}
      </Dialog>
    </>
  );
}

export function AgencyPlacementsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedApplication, setSelectedApplication] = useState<Application | null>(null);
  const [agreedSalary, setAgreedSalary] = useState("");
  const [startDate, setStartDate] = useState("");
  const [guardianProfileId, setGuardianProfileId] = useState("");

  const listQuery = useQuery({
    queryKey: ["agency", "placements", status, page],
    queryFn: () =>
      apiGetWithMeta<{ placements: Placement[]; statusCounts: Record<string, number> }>("/agency/placements", {
        status: status || undefined,
        page,
        pageSize: 20,
      }),
  });

  // Applications that are ready to become a placement.
  const candidatesQuery = useQuery({
    queryKey: ["agency", "applications", "placement-candidates"],
    queryFn: () =>
      apiGetWithMeta<{ applications: Application[] }>("/agency/applications", {
        status: "SHORTLISTED,SELECTED",
        pageSize: 50,
      }),
    enabled: dialogOpen,
  });

  // Guardians of the agency, used when a circular has no guardian attached.
  const guardiansQuery = useQuery({
    queryKey: ["agency", "guardians", "placement"],
    queryFn: () => apiGetWithMeta<{ guardians: Array<{ id: string; fullName: string }> }>("/agency/guardians", { pageSize: 50 }),
    enabled: dialogOpen,
  });

  const createMutation = useMutation({
    mutationFn: (application: Application) =>
      api.post("/agency/placements", {
        applicationId: application.id,
        circularId: application.circularId,
        tutorProfileId: application.tutorProfileId,
        guardianProfileId: application.circular.guardianProfileId ?? guardianProfileId,
        agreedSalary: Number(agreedSalary),
        startDate: new Date(startDate).toISOString(),
      }),
    onSuccess: () => {
      toast.push(t("placement.created"));
      setDialogOpen(false);
      setSelectedApplication(null);
      setAgreedSalary("");
      setStartDate("");
      setGuardianProfileId("");
      void queryClient.invalidateQueries({ queryKey: ["agency", "placements"] });
      void queryClient.invalidateQueries({ queryKey: ["agency", "analytics"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ placementId, next }: { placementId: string; next: string }) =>
      api.patch(`/agency/placements/${placementId}/status`, { status: next }),
    onSuccess: () => {
      toast.push(t("placement.created"));
      void queryClient.invalidateQueries({ queryKey: ["agency", "placements"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const counts = listQuery.data?.data.statusCounts ?? {};
  const placements = listQuery.data?.data.placements ?? [];
  const candidates = candidatesQuery.data?.data.applications ?? [];

  return (
    <>
      <Card>
        <CardHeader
          title={t("placement.list")}
          description={t("placement.emptyBody")}
          action={
            <Button size="sm" icon={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => setDialogOpen(true)}>
              {t("placement.new")}
            </Button>
          }
        />
        <CardBody className="flex flex-col gap-3">
        <Select
          label={t("agency.filterStatus")}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          placeholder={t("common.all")}
          options={[
            { value: "PENDING_CONFIRMATION", label: `${t("status.pendingConfirmation")} (${counts.PENDING_CONFIRMATION ?? 0})` },
            { value: "CONFIRMED", label: `${t("status.confirmed")} (${counts.CONFIRMED ?? 0})` },
            { value: "ACTIVE", label: `${t("status.active")} (${counts.ACTIVE ?? 0})` },
            { value: "COMPLETED", label: `${t("status.completed")} (${counts.COMPLETED ?? 0})` },
            { value: "CANCELLED", label: `${t("status.cancelled")} (${counts.CANCELLED ?? 0})` },
          ]}
        />
        {listQuery.isLoading ? <Spinner /> : null}
        {listQuery.isError ? <ErrorState onRetry={() => void listQuery.refetch()} /> : null}
        {placements.length === 0 ? <EmptyState title={t("placement.empty")} body={t("placement.emptyBody")} /> : null}

        <div className="flex flex-col gap-2">
          {placements.map((placement) => (
            <div key={placement.id} className="rounded-xl border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-slate-900">{placement.tutorProfile.fullName}</p>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {placement.circular?.title ?? "—"} · {placement.guardianProfile.fullName}
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {t("placement.agreedSalary")}: {formatMoney(placement.agreedSalary, locale)} ·{" "}
                    {t("placement.startDate")}: {formatDate(placement.startDate, locale)}
                  </p>
                </div>
                <Badge tone={statusTone(placement.status)}>{t(statusKey(placement.status))}</Badge>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {placement.status === "PENDING_CONFIRMATION" ? (
                  <Button size="sm" onClick={() => statusMutation.mutate({ placementId: placement.id, next: "CONFIRMED" })}>
                    {t("placement.confirm")}
                  </Button>
                ) : null}
                {placement.status === "CONFIRMED" ? (
                  <Button size="sm" onClick={() => statusMutation.mutate({ placementId: placement.id, next: "ACTIVE" })}>
                    {t("placement.markActive")}
                  </Button>
                ) : null}
                {placement.status === "ACTIVE" ? (
                  <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ placementId: placement.id, next: "COMPLETED" })}>
                    {t("placement.markComplete")}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </CardBody>
      {listQuery.data?.meta ? (
        <Pagination
          page={listQuery.data.meta.page}
          totalPages={listQuery.data.meta.totalPages}
          total={listQuery.data.meta.total}
          onChange={setPage}
          label={t("placement.list")}
        />
      ) : null}
      </Card>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={t("placement.new")}
        description={t("placement.emptyBody")}
        size="lg"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setDialogOpen(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              disabled={!selectedApplication || !agreedSalary || !startDate}
              loading={createMutation.isPending}
              onClick={() => selectedApplication && createMutation.mutate(selectedApplication)}
            >
              {t("common.confirm")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-[13px] font-medium text-slate-700">{t("application.shortlist")}</p>
            {candidatesQuery.isLoading ? <Spinner /> : null}
            {candidates.length === 0 ? (
              <EmptyState
                title={t("application.empty")}
                body={t("application.emptyBody")}
                icon={<UserCheck className="h-5 w-5" aria-hidden="true" />}
              />
            ) : null}
            <div className="mt-2 flex flex-col gap-2">
              {candidates.map((application) => (
                <button
                  key={application.id}
                  type="button"
                  data-testid="placement-candidate"
                  onClick={() => {
                    setSelectedApplication(application);
                    setAgreedSalary(application.circular.salaryAmount);
                    setGuardianProfileId(application.circular.guardianProfileId ?? "");
                  }}
                  className={`rounded-xl border px-3.5 py-3 text-left transition ${
                    selectedApplication?.id === application.id
                      ? "border-brand-400 bg-brand-50"
                      : "border-slate-200 hover:border-brand-300"
                  }`}
                >
                  <p className="text-[14px] font-medium text-slate-800">
                    {application.tutorProfile.fullName}
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {application.circular.referenceCode} · {application.circular.title}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {selectedApplication ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t("placement.agreedSalary")}
                type="number"
                min={0}
                required
                value={agreedSalary}
                onChange={(event) => setAgreedSalary(event.target.value)}
              />
              <Input
                label={t("placement.startDate")}
                type="date"
                required
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
              <Select
                label={t("placement.guardian")}
                value={guardianProfileId}
                onChange={(event) => setGuardianProfileId(event.target.value)}
                placeholder={t("common.all")}
                className="sm:col-span-2"
                options={(guardiansQuery.data?.data.guardians ?? []).map((guardian) => ({
                  value: guardian.id,
                  label: guardian.fullName,
                }))}
              />
            </div>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}

export function AgencyFeesPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [method, setMethod] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  const feesQuery = useQuery({
    queryKey: ["agency", "fees"],
    queryFn: () =>
      api.get<{ fees: Fee[]; summary: { totalBilled: string; totalCollected: string; outstanding: string } | null }>(
        "/agency/placements/fees/all",
      ),
  });

  const statusMutation = useMutation({
    mutationFn: ({ feeId, next, evidence }: { feeId: string; next: string; evidence?: Record<string, string> }) =>
      api.patch(`/agency/placements/fees/${feeId}`, { status: next, ...evidence }),
    onSuccess: () => {
      toast.push(t("fee.paidRecorded"));
      setMethod("");
      setReference("");
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["agency", "fees"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const fees = feesQuery.data?.fees ?? [];
  const summary = feesQuery.data?.summary;

  return (
    <div className="flex flex-col gap-4">
      {summary ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label={t("fee.billed")} value={formatMoney(summary.totalBilled, locale)} icon={<Wallet className="h-4 w-4" aria-hidden="true" />} />
          <StatCard label={t("fee.collected")} value={formatMoney(summary.totalCollected, locale)} tone="success" icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />} />
          <StatCard label={t("fee.outstanding")} value={formatMoney(summary.outstanding, locale)} tone="warning" icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />} />
        </div>
      ) : null}

      <Card>
        <CardHeader title={t("fee.list")} description={t("fee.notPaidNotice")} />
        <CardBody className="flex flex-col gap-3">
          {feesQuery.isLoading ? <Spinner /> : null}
          {feesQuery.isError ? <ErrorState onRetry={() => void feesQuery.refetch()} /> : null}
          {fees.length === 0 ? <EmptyState title={t("fee.empty")} body={t("fee.emptyBody")} /> : null}

          <div className="flex flex-col gap-2">
            {fees.map((fee) => (
              <div key={fee.id} className="rounded-xl border border-slate-200 p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-slate-900">
                      {fee.placement?.tutorProfile.fullName ?? "—"}
                    </p>
                    <p className="mt-0.5 text-[12px] text-slate-500">
                      {fee.placement?.circular?.referenceCode ?? "—"} · {fee.placement?.guardianProfile.fullName ?? "—"}
                    </p>
                    <p className="mt-0.5 text-[12px] text-slate-500">
                      {t("fee.policyVersion")}: {fee.policyVersion}
                      {fee.agreedAt ? ` · ${t("fee.agreedAt")}: ${formatDate(fee.agreedAt, locale)}` : ""}
                    </p>
                    {fee.paymentReference ? (
                      <p className="mt-0.5 text-[12px] text-slate-500">
                        {t("fee.paymentReference")}: {fee.paymentReference}
                        {fee.paymentMethod ? ` · ${fee.paymentMethod}` : ""}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="text-[14px] font-semibold text-slate-900">{formatMoney(fee.amount, locale)}</span>
                    <Badge tone={statusTone(fee.status)}>{t(statusKey(fee.status))}</Badge>
                  </div>
                </div>

                {fee.status !== "PAID" ? (
                  <div className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
                    <Select
                      label={t("fee.paymentMethod")}
                      value={method}
                      onChange={(event) => setMethod(event.target.value)}
                      placeholder={t("common.none")}
                      options={[
                        { value: "MANUAL_CASH", label: "Cash" },
                        { value: "BKASH", label: "bKash" },
                        { value: "NAGAD", label: "Nagad" },
                        { value: "ROCKET", label: "Rocket" },
                        { value: "BANK_TRANSFER", label: "Bank transfer" },
                        { value: "CARD", label: "Card" },
                        { value: "OTHER", label: "Other" },
                      ]}
                    />
                    <Input
                      label={t("fee.paymentReference")}
                      value={reference}
                      onChange={(event) => setReference(event.target.value)}
                    />
                    <Input
                      label={t("fee.paymentNote")}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    <div className="sm:col-span-3">
                      <Button
                        size="sm"
                        loading={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            feeId: fee.id,
                            next: "PAID",
                            evidence: {
                              ...(method ? { paymentMethod: method } : {}),
                              ...(reference ? { paymentReference: reference } : {}),
                              ...(note ? { paymentNote: note } : {}),
                            },
                          })
                        }
                      >
                        {t("fee.markPaid")}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
