import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, Plus } from "lucide-react";
import { api, ApiError, apiGetWithMeta, downloadCsv } from "../../lib/api";
import { formatDate, formatMoney, statusKey, curriculumKey, teachingModeKey } from "../../lib/format";
import type { Circular } from "../../lib/types";
import { useLocale } from "../../hooks/useLocale";
import { Badge, statusTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { EmptyState, ErrorState, Spinner } from "../../components/ui/Feedback";
import { Input, Select, Textarea } from "../../components/ui/Field";
import { Pagination } from "../../components/ui/Pagination";
import { useToast } from "../../components/ui/Toast";

export function AgencyCircularsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  // The filter lives in the address so a filtered list can be shared or
  // bookmarked, and so the browser back button works.
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get("status") ?? "";
  const query = searchParams.get("q") ?? "";
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(query);

  const updateParams = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    params.delete("page");
    setSearchParams(params);
  };

  const setStatus = (next: string) => updateParams({ status: next || null });

  const listQuery = useQuery({
    queryKey: ["agency", "circulars", status, page, query],
    queryFn: () =>
      apiGetWithMeta<{ circulars: Circular[]; statusCounts: Record<string, number> }>("/agency/circulars", {
        status: status || undefined,
        q: query || undefined,
        page,
        pageSize: 20,
      }),
  });

  const publishMutation = useMutation({
    mutationFn: (circularId: string) => api.post(`/agency/circulars/${circularId}/publish`),
    onSuccess: () => {
      toast.push(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: ["agency", "circulars"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ circularId, next }: { circularId: string; next: string }) =>
      api.post(`/agency/circulars/${circularId}/status`, { status: next }),
    onSuccess: () => {
      toast.push(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: ["agency", "circulars"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const counts = listQuery.data?.data.statusCounts ?? {};
  const circulars = listQuery.data?.data.circulars ?? [];

  return (
    <Card>
      <CardHeader
        title={t("agency.circularsSubtitle")}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void downloadCsv("/agency/circulars/export.csv", `circulars-${Date.now()}.csv`)}
              icon={<Download className="h-4 w-4" aria-hidden="true" />}
            >
              {t("common.exportCsv")}
            </Button>
            <Link to="/workspace/agency/circulars/new">
              <Button size="sm" icon={<Plus className="h-4 w-4" aria-hidden="true" />}>
                {t("agency.newCircular")}
              </Button>
            </Link>
          </div>
        }
      />
      <CardBody className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label={t("agency.filterStatus")}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            placeholder={t("common.all")}
            options={[
              { value: "DRAFT", label: `${t("status.draft")} (${counts.DRAFT ?? 0})` },
              { value: "PENDING_REVIEW", label: `${t("status.pendingReview")} (${counts.PENDING_REVIEW ?? 0})` },
              { value: "PUBLISHED", label: `${t("status.published")} (${counts.PUBLISHED ?? 0})` },
              { value: "PAUSED", label: `${t("status.paused")} (${counts.PAUSED ?? 0})` },
              { value: "FILLED", label: `${t("status.filled")} (${counts.FILLED ?? 0})` },
              { value: "EXPIRED", label: `${t("status.expired")} (${counts.EXPIRED ?? 0})` },
              { value: "CANCELLED", label: `${t("status.cancelled")} (${counts.CANCELLED ?? 0})` },
            ]}
          />
          <Input
            label={t("common.search")}
            value={search}
            onChange={(event) => {
              const value = event.target.value;
              setSearch(value);
              setPage(1);
              updateParams({ q: value || null });
            }}
            placeholder={t("public.searchPlaceholder")}
          />
        </div>

        {listQuery.isLoading ? <Spinner /> : null}
        {listQuery.isError ? <ErrorState onRetry={() => void listQuery.refetch()} /> : null}

        {circulars.length === 0 ? (
          <EmptyState title={t("circular.empty")} body={t("circular.emptyBody")} />
        ) : null}

        <div className="flex flex-col gap-2">
          {circulars.map((circular) => (
            <div key={circular.id} data-testid="circular-row" className="rounded-xl border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-slate-900">{circular.title}</p>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {circular.referenceCode} · {curriculumKey(circular.curriculum)} · {circular.classLevel} ·{" "}
                    {circular.district} · {formatMoney(circular.salaryAmount, locale)}
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate-400">
                    {t("circular.applicationsCount")}: {circular._count?.applications ?? 0} ·{" "}
                    {t("circular.placementsCount")}: {circular._count?.placements ?? 0}
                    {circular.deadline ? ` · ${t("public.deadline")}: ${formatDate(circular.deadline, locale)}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={statusTone(circular.status)} data-testid="status-badge">
                    {t(statusKey(circular.status))}
                  </Badge>
                  {circular.status === "DRAFT" || circular.status === "PENDING_REVIEW" ? (
                    <Button size="sm" onClick={() => publishMutation.mutate(circular.id)}>
                      {t("common.publish")}
                    </Button>
                  ) : null}
                  {circular.status === "PUBLISHED" ? (
                    <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ circularId: circular.id, next: "PAUSED" })}>
                      {t("common.pause")}
                    </Button>
                  ) : null}
                  {["PUBLISHED", "PAUSED"].includes(circular.status) ? (
                    <Button size="sm" variant="ghost" onClick={() => statusMutation.mutate({ circularId: circular.id, next: "CANCELLED" })}>
                      {t("common.cancelAction")}
                    </Button>
                  ) : null}
                </div>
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
          label={t("circular.list")}
        />
      ) : null}
    </Card>
  );
}

const emptyCircular = {
  title: "",
  curriculum: "BANGLA_MEDIUM",
  classLevel: "SSC",
  subjects: "",
  studentCount: "1",
  teachingMode: "HOME",
  division: "Dhaka",
  district: "Dhaka",
  locality: "",
  locationDetails: "",
  daysPerWeek: "2",
  minutesPerSession: "60",
  salaryAmount: "",
  agencyFeeDisclosure: "NOT_DISCLOSED",
  agencyFeeAmount: "",
  agencyFeeNote: "",
  deadline: "",
  preferredStartDate: "",
  specialRequirements: "",
  guardianConsent: true,
  genderPreference: "ANY",
  minimumExperienceYears: "0",
};

export function AgencyCircularEditorPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { id } = useParamsId();
  const [form, setForm] = useState({ ...emptyCircular });
  const [duplicates, setDuplicates] = useState<Array<{ id: string; referenceCode: string; title: string; status: string }>>([]);

  const locationsQuery = useQuery({
    queryKey: ["reference", "locations"],
    queryFn: () => api.get<{ divisions: Array<{ en: string; bn: string; districts: Array<{ en: string; bn: string }> }> }>("/reference/locations"),
  });

  const existingQuery = useQuery({
    queryKey: ["agency", "circular", id],
    queryFn: () => api.get<{ circular: Circular }>(`/agency/circulars/${id}`),
    enabled: Boolean(id),
  });

  useEffect(() => {
    const circular = existingQuery.data?.circular;
    if (!circular) return;
    setForm({
      title: circular.title,
      curriculum: circular.curriculum,
      classLevel: circular.classLevel,
      subjects: circular.subjects.join(", "),
      studentCount: String(circular.studentCount ?? 1),
      teachingMode: circular.teachingMode,
      division: circular.division,
      district: circular.district,
      locality: circular.locality ?? "",
      locationDetails: circular.locationDetails ?? "",
      daysPerWeek: String(circular.daysPerWeek ?? 2),
      minutesPerSession: String(circular.minutesPerSession ?? 60),
      salaryAmount: circular.salaryAmount,
      agencyFeeDisclosure: circular.agencyFeeDisclosure,
      agencyFeeAmount: circular.agencyFeeAmount ?? "",
      agencyFeeNote: circular.agencyFeeNote ?? "",
      deadline: circular.deadline ? circular.deadline.slice(0, 10) : "",
      preferredStartDate: circular.preferredStartDate ? circular.preferredStartDate.slice(0, 10) : "",
      specialRequirements: circular.specialRequirements ?? "",
      guardianConsent: true,
      genderPreference: "ANY",
      minimumExperienceYears: "0",
    });
  }, [existingQuery.data]);

  const divisions = locationsQuery.data?.divisions ?? [];
  const districts = divisions.find((division) => division.en === form.division)?.districts ?? [];

  const payload = () => ({
    title: form.title,
    curriculum: form.curriculum,
    classLevel: form.classLevel,
    subjects: form.subjects
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
    studentCount: Number(form.studentCount || 1),
    teachingMode: form.teachingMode,
    division: form.division,
    district: form.district,
    locality: form.locality || undefined,
    locationDetails: form.locationDetails || undefined,
    daysPerWeek: Number(form.daysPerWeek || 2),
    minutesPerSession: Number(form.minutesPerSession || 60),
    salaryAmount: Number(form.salaryAmount || 0),
    agencyFeeDisclosure: form.agencyFeeDisclosure,
    agencyFeeAmount: form.agencyFeeAmount ? Number(form.agencyFeeAmount) : null,
    agencyFeeNote: form.agencyFeeNote || undefined,
    deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
    preferredStartDate: form.preferredStartDate ? new Date(form.preferredStartDate).toISOString() : null,
    specialRequirements: form.specialRequirements || undefined,
    guardianConsent: form.guardianConsent,
    tutorPreferences: {
      genderPreference: form.genderPreference,
      minimumExperienceYears: Number(form.minimumExperienceYears || 0),
    },
  });

  const saveMutation = useMutation({
    mutationFn: (): Promise<{ potentialDuplicates?: Array<{ id: string; referenceCode: string; title: string; status: string }> }> =>
      id
        ? api.patch<{ potentialDuplicates?: Array<{ id: string; referenceCode: string; title: string; status: string }> }>(
            `/agency/circulars/${id}`,
            payload(),
          )
        : api.post<{ potentialDuplicates?: Array<{ id: string; referenceCode: string; title: string; status: string }> }>(
            "/agency/circulars",
            payload(),
          ),
    onSuccess: (result) => {
      if (result?.potentialDuplicates?.length) {
        setDuplicates(result.potentialDuplicates);
        toast.push(t("circular.duplicatesFound"), "error");
        return;
      }
      toast.push(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: ["agency", "circulars"] });
      window.location.href = "/workspace/agency/circulars";
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  return (
    <Card>
      <CardHeader title={id ? t("circular.edit") : t("agency.newCircular")} description={t("circular.list")} />
      <CardBody>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            saveMutation.mutate();
          }}
        >
          <div className="sm:col-span-2">
            <Input
              label={t("circular.subject")}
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
              required
              hint="Mathematics, Physics"
              value={form.subjects}
              onChange={(event) => setForm({ ...form, subjects: event.target.value })}
            />
          </div>
          <Input
            label={t("circular.studentCount")}
            type="number"
            min={1}
            max={20}
            value={form.studentCount}
            onChange={(event) => setForm({ ...form, studentCount: event.target.value })}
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
          <Input
            label={t("circular.salary")}
            type="number"
            min={0}
            required
            value={form.salaryAmount}
            onChange={(event) => setForm({ ...form, salaryAmount: event.target.value })}
          />
          <Input
            label={t("circular.daysPerWeek")}
            type="number"
            min={1}
            max={7}
            value={form.daysPerWeek}
            onChange={(event) => setForm({ ...form, daysPerWeek: event.target.value })}
          />
          <Input
            label={t("circular.minutesPerSession")}
            type="number"
            min={20}
            max={300}
            value={form.minutesPerSession}
            onChange={(event) => setForm({ ...form, minutesPerSession: event.target.value })}
          />
          <Select
            label={t("circular.agencyFeeDisclosure")}
            value={form.agencyFeeDisclosure}
            onChange={(event) => setForm({ ...form, agencyFeeDisclosure: event.target.value })}
            options={[
              { value: "NOT_DISCLOSED", label: t("public.agencyFeeNotDisclosed") },
              { value: "FIXED", label: t("agency.feeFixed") },
              { value: "PERCENTAGE", label: t("agency.feePercentage") },
              { value: "NEGOTIATED", label: t("agency.feeManual") },
            ]}
          />
          {form.agencyFeeDisclosure === "FIXED" ? (
            <Input
              label={t("circular.agencyFeeAmount")}
              type="number"
              min={0}
              value={form.agencyFeeAmount}
              onChange={(event) => setForm({ ...form, agencyFeeAmount: event.target.value })}
            />
          ) : null}
          <Input
            label={t("circular.deadline")}
            type="date"
            value={form.deadline}
            onChange={(event) => setForm({ ...form, deadline: event.target.value })}
          />
          <Input
            label={t("circular.preferredStart")}
            type="date"
            value={form.preferredStartDate}
            onChange={(event) => setForm({ ...form, preferredStartDate: event.target.value })}
          />
          <Select
            label={t("circular.genderPreference")}
            value={form.genderPreference}
            onChange={(event) => setForm({ ...form, genderPreference: event.target.value })}
            options={[
              { value: "ANY", label: t("circular.genderAny") },
              { value: "FEMALE", label: t("circular.genderFemale") },
              { value: "MALE", label: t("circular.genderMale") },
            ]}
          />
          <Input
            label={t("circular.minExperience")}
            type="number"
            min={0}
            max={30}
            value={form.minimumExperienceYears}
            onChange={(event) => setForm({ ...form, minimumExperienceYears: event.target.value })}
          />
          <div className="sm:col-span-2">
            <Textarea
              label={t("circular.locationDetails")}
              value={form.locationDetails}
              onChange={(event) => setForm({ ...form, locationDetails: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <Textarea
              label={t("circular.specialRequirements")}
              value={form.specialRequirements}
              onChange={(event) => setForm({ ...form, specialRequirements: event.target.value })}
            />
          </div>
          <label className="flex items-start gap-2.5 text-sm text-slate-700 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.guardianConsent}
              onChange={(event) => setForm({ ...form, guardianConsent: event.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            {t("circular.guardianConsent")}
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" loading={saveMutation.isPending}>
              {saveMutation.isPending ? t("common.saving") : t("common.save")}
            </Button>
          </div>
        </form>

        {duplicates.length > 0 ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
            <p className="text-[13px] font-semibold text-amber-900">{t("circular.duplicatesFound")}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-amber-800">{t("circular.duplicatesBody")}</p>
            <ul className="mt-2 flex flex-col gap-1">
              {duplicates.map((duplicate) => (
                <li key={duplicate.id} className="text-[12px] text-amber-900">
                  {duplicate.referenceCode} · {duplicate.title}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

function useParamsId(): { id?: string } {
  const params = useParams();
  const value = params.id;
  return { id: value && value !== "new" ? value : undefined };
}
