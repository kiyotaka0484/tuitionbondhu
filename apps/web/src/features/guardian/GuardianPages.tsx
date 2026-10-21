import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Search, Star, Users } from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { formatMoney, statusKey, curriculumKey, teachingModeKey } from "../../lib/format";
import type { TuitionRequest } from "../../lib/types";
import { useAuth } from "../../hooks/useAuth";
import { useLocale } from "../../hooks/useLocale";
import { Badge, statusTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { EmptyState, ErrorState, Spinner, StatCard } from "../../components/ui/Feedback";
import { Input, Select, Textarea } from "../../components/ui/Field";
import { useToast } from "../../components/ui/Toast";

type Recommendation = {
  tutorProfileId: string;
  fullName: string;
  photoUrl: string | null;
  verificationStatus: string;
  score: number;
  reasons: Array<{ key: string; label: string; labelBn: string; points: number; max: number; detail: string; detailBn: string }>;
};

export function GuardianDashboardPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const { guardianProfile } = useAuth();

  const requestsQuery = useQuery({
    queryKey: ["guardian", "requests"],
    queryFn: () => api.get<{ requests: TuitionRequest[] }>("/guardian/requests"),
  });

  const requests = requestsQuery.data?.requests ?? [];
  const open = requests.filter((request) => ["OPEN", "MATCHING"].includes(request.status));

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label={t("guardian.myRequests")}
          value={requests.length}
          icon={<ClipboardList className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label={t("guardian.statusOpen")}
          value={open.length}
          tone="warning"
          icon={<Search className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label={t("guardian.consent")}
          value={t(statusKey(guardianProfile?.consentStatus ?? "PENDING"))}
          tone="success"
          icon={<Users className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      <Card>
        <CardHeader
          title={t("guardian.myRequests")}
          action={
            <Button size="sm" onClick={() => (window.location.href = "/workspace/guardian/requests/new")}>
              {t("guardian.newRequest")}
            </Button>
          }
        />
        <CardBody className="flex flex-col gap-3">
          {requestsQuery.isLoading ? <Spinner /> : null}
          {requestsQuery.isError ? <ErrorState onRetry={() => void requestsQuery.refetch()} /> : null}
          {requests.length === 0 ? (
            <EmptyState title={t("guardian.requestsEmpty")} body={t("guardian.requestsEmptyBody")} />
          ) : null}
          {requests.map((request) => (
            <div
              key={request.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium text-slate-800">{request.title}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">
                  {request.referenceCode} · {request.district} ·{" "}
                  {request.budgetMax ? formatMoney(request.budgetMax, locale) : "—"}
                </p>
              </div>
              <Badge tone={statusTone(request.status)}>{t(statusKey(request.status))}</Badge>
            </div>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardBody className="flex flex-col gap-2">
          <p className="text-[13px] font-medium text-slate-800">{t("guardian.contactNotice")}</p>
          <p className="text-[12px] leading-relaxed text-slate-500">{t("public.noPublicContact")}</p>
        </CardBody>
      </Card>
    </div>
  );
}

export function GuardianRequestsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [selected, setSelected] = useState<string | null>(null);

  const requestsQuery = useQuery({
    queryKey: ["guardian", "requests"],
    queryFn: () => api.get<{ requests: TuitionRequest[] }>("/guardian/requests"),
  });

  const recommendationsQuery = useQuery({
    queryKey: ["guardian", "recommendations", selected],
    queryFn: () => api.get<{ recommendations: Recommendation[] }>(`/guardian/requests/${selected}/recommendations`),
    enabled: Boolean(selected),
  });

  const closeMutation = useMutation({
    mutationFn: (requestId: string) => api.patch(`/guardian/requests/${requestId}`, { status: "CLOSED" }),
    onSuccess: () => {
      toast.push(t("guardian.requestUpdated"));
      void queryClient.invalidateQueries({ queryKey: ["guardian", "requests"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const requests = requestsQuery.data?.requests ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title={t("guardian.myRequests")}
          action={
            <Button size="sm" onClick={() => (window.location.href = "/workspace/guardian/requests/new")}>
              {t("guardian.newRequest")}
            </Button>
          }
        />
        <CardBody className="flex flex-col gap-3">
          {requestsQuery.isLoading ? <Spinner /> : null}
          {requestsQuery.isError ? <ErrorState onRetry={() => void requestsQuery.refetch()} /> : null}
          {requests.length === 0 ? (
            <EmptyState title={t("guardian.requestsEmpty")} body={t("guardian.requestsEmptyBody")} />
          ) : null}
          {requests.map((request) => (
            <div key={request.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-slate-900">{request.title}</p>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {request.referenceCode} · {curriculumKey(request.curriculum)} · {request.classLevel} ·{" "}
                    {teachingModeKey(request.teachingMode)}
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {request.subjects.join(", ")} · {request.district}
                    {request.locality ? `, ${request.locality}` : ""}
                  </p>
                  {request.budgetMin || request.budgetMax ? (
                    <p className="mt-1 text-[12px] font-medium text-slate-700">
                      {formatMoney(request.budgetMin ?? 0, locale)} – {formatMoney(request.budgetMax ?? 0, locale)}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge tone={statusTone(request.status)}>{t(statusKey(request.status))}</Badge>
                  <div className="flex gap-1.5">
                    <Button variant="secondary" size="sm" onClick={() => setSelected(request.id)}>
                      {t("guardian.recommendations")}
                    </Button>
                    {["OPEN", "MATCHING"].includes(request.status) ? (
                      <Button variant="ghost" size="sm" onClick={() => closeMutation.mutate(request.id)}>
                        {t("guardian.closed")}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </CardBody>
      </Card>

      {selected ? (
        <Card>
          <CardHeader title={t("guardian.recommendations")} description={t("match.subtitle")} />
          <CardBody className="flex flex-col gap-3">
            {recommendationsQuery.isLoading ? <Spinner /> : null}
            {recommendationsQuery.isError ? <ErrorState onRetry={() => void recommendationsQuery.refetch()} /> : null}
            {(recommendationsQuery.data?.recommendations.length ?? 0) === 0 ? (
              <EmptyState
                title={t("guardian.recommendationsEmpty")}
                body={t("guardian.recommendationsEmptyBody")}
                icon={<Star className="h-5 w-5" aria-hidden="true" />}
              />
            ) : null}
            {recommendationsQuery.data?.recommendations.map((recommendation) => (
              <div key={recommendation.tutorProfileId} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[14px] font-semibold text-slate-900">{recommendation.fullName}</p>
                  <Badge tone={recommendation.verificationStatus === "VERIFIED" ? "success" : "neutral"}>
                    {t(statusKey(recommendation.verificationStatus))}
                  </Badge>
                </div>
                <p className="mt-1 text-[12px] font-medium text-brand-700">
                  {t("match.score")}: {recommendation.score.toFixed(1)} / 100
                </p>
                <ul className="mt-2 flex flex-col gap-1">
                  {recommendation.reasons
                    .filter((reason) => reason.points > 0)
                    .map((reason) => (
                      <li key={reason.key} className="text-[12px] text-slate-600">
                        <span className="font-medium text-slate-700">
                          {locale === "bn" ? reason.labelBn : reason.label}
                        </span>{" "}
                        — {locale === "bn" ? reason.detailBn : reason.detail} (+{reason.points})
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

export function GuardianRequestFormPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    title: "",
    curriculum: "BANGLA_MEDIUM",
    classLevel: "SSC",
    subjects: "",
    budgetMin: "",
    budgetMax: "",
    teachingMode: "HOME",
    division: "Dhaka",
    district: "Dhaka",
    locality: "",
    details: "",
  });

  const locationsQuery = useQuery({
    queryKey: ["reference", "locations"],
    queryFn: () =>
      api.get<{ divisions: Array<{ en: string; bn: string; districts: Array<{ en: string; bn: string }> }> }>(
        "/reference/locations",
      ),
  });

  const mutation = useMutation({
    mutationFn: () =>
      api.post("/guardian/requests", {
        title: form.title,
        curriculum: form.curriculum,
        classLevel: form.classLevel,
        subjects: form.subjects
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
        budgetMin: form.budgetMin ? Number(form.budgetMin) : undefined,
        budgetMax: form.budgetMax ? Number(form.budgetMax) : undefined,
        teachingMode: form.teachingMode,
        division: form.division,
        district: form.district,
        locality: form.locality || undefined,
        details: form.details || undefined,
      }),
    onSuccess: () => {
      toast.push(t("guardian.requestCreated"));
      void queryClient.invalidateQueries({ queryKey: ["guardian", "requests"] });
      window.location.href = "/workspace/guardian/requests";
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const divisions = locationsQuery.data?.divisions ?? [];
  const districts = divisions.find((division) => division.en === form.division)?.districts ?? [];

  return (
    <Card>
      <CardHeader title={t("guardian.newRequest")} description={t("guardian.contactNotice")} />
      <CardBody>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            mutation.mutate();
          }}
        >
          <div className="sm:col-span-2">
            <Input
              label={t("guardian.requestTitle")}
              required
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
          </div>
          <Select
            label={t("circular.curriculum")}
            value={form.curriculum}
            onChange={(event) => setForm({ ...form, curriculum: event.target.value })}
            options={[
              { value: "BANGLA_MEDIUM", label: curriculumKey("BANGLA_MEDIUM") },
              { value: "ENGLISH_VERSION", label: curriculumKey("ENGLISH_VERSION") },
              { value: "ENGLISH_MEDIUM", label: curriculumKey("ENGLISH_MEDIUM") },
              { value: "MADRASA", label: curriculumKey("MADRASA") },
              { value: "UNIVERSITY", label: curriculumKey("UNIVERSITY") },
            ]}
          />
          <Input
            label={t("circular.classLevel")}
            required
            value={form.classLevel}
            onChange={(event) => setForm({ ...form, classLevel: event.target.value })}
          />
          <div className="sm:col-span-2">
            <Input
              label={t("circular.subjects")}
              hint="Mathematics, Physics"
              required
              value={form.subjects}
              onChange={(event) => setForm({ ...form, subjects: event.target.value })}
            />
          </div>
          <Input
            label={t("guardian.budgetMin")}
            type="number"
            min={0}
            value={form.budgetMin}
            onChange={(event) => setForm({ ...form, budgetMin: event.target.value })}
          />
          <Input
            label={t("guardian.budgetMax")}
            type="number"
            min={0}
            value={form.budgetMax}
            onChange={(event) => setForm({ ...form, budgetMax: event.target.value })}
          />
          <Select
            label={t("circular.teachingMode")}
            value={form.teachingMode}
            onChange={(event) => setForm({ ...form, teachingMode: event.target.value })}
            options={[
              { value: "HOME", label: teachingModeKey("HOME") },
              { value: "ONLINE", label: teachingModeKey("ONLINE") },
              { value: "HYBRID", label: teachingModeKey("HYBRID") },
            ]}
          />
          <Select
            label={t("circular.division")}
            value={form.division}
            onChange={(event) => setForm({ ...form, division: event.target.value, district: "" })}
            options={divisions.map((division) => ({ value: division.en, label: division.en }))}
          />
          <Select
            label={t("circular.district")}
            value={form.district}
            onChange={(event) => setForm({ ...form, district: event.target.value })}
            options={districts.map((district) => ({ value: district.en, label: district.en }))}
          />
          <Input
            label={t("circular.locality")}
            value={form.locality}
            onChange={(event) => setForm({ ...form, locality: event.target.value })}
          />
          <div className="sm:col-span-2">
            <Textarea
              label={t("guardian.details")}
              value={form.details}
              onChange={(event) => setForm({ ...form, details: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" loading={mutation.isPending}>
              {mutation.isPending ? t("common.saving") : t("common.submit")}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
