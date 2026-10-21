import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bookmark, CheckCircle2, FileText, Search, ShieldCheck, UserCog } from "lucide-react";
import { api, ApiError, apiGetWithMeta } from "../../lib/api";
import { formatDate, formatMoney, statusKey } from "../../lib/format";
import type { Application, Circular, PageMeta, TutorProfile } from "../../lib/types";
import { useAuth } from "../../hooks/useAuth";
import { useLocale } from "../../hooks/useLocale";
import { Badge, statusTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { EmptyState, ErrorState, Spinner, StatCard } from "../../components/ui/Feedback";
import { Input, Select, Textarea } from "../../components/ui/Field";
import { useToast } from "../../components/ui/Toast";

export function TutorDashboardPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const { tutorProfile } = useAuth();

  const applicationsQuery = useQuery({
    queryKey: ["tutor", "applications"],
    queryFn: () => api.get<{ applications: Application[] }>("/tutor/applications"),
  });

  const savedQuery = useQuery({
    queryKey: ["tutor", "saved"],
    queryFn: () => api.get<{ saved: Circular[] }>("/tutor/saved"),
  });

  const applications = applicationsQuery.data?.applications ?? [];
  const active = applications.filter((application) =>
    ["SUBMITTED", "UNDER_REVIEW", "SHORTLISTED", "INTERVIEW_SCHEDULED", "GUARDIAN_REVIEW", "SELECTED"].includes(
      application.status,
    ),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("application.mine")} value={applications.length} icon={<FileText className="h-4 w-4" aria-hidden="true" />} />
        <StatCard label={t("status.underReview")} value={active.length} tone="warning" icon={<Search className="h-4 w-4" aria-hidden="true" />} />
        <StatCard label={t("tutor.savedCirculars")} value={savedQuery.data?.saved.length ?? 0} tone="neutral" icon={<Bookmark className="h-4 w-4" aria-hidden="true" />} />
        <StatCard
          label={t("tutor.profileCompletion")}
          value={`${tutorProfile?.profileCompletion ?? 0}%`}
          tone="success"
          icon={<UserCog className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={t("tutor.myApplications")}
            action={
              <Link to="/workspace/tutor/applications">
                <Button variant="ghost" size="sm">
                  {t("common.viewAll")}
                </Button>
              </Link>
            }
          />
          <CardBody className="flex flex-col gap-3">
            {applicationsQuery.isLoading ? <Spinner /> : null}
            {applicationsQuery.isError ? <ErrorState onRetry={() => void applicationsQuery.refetch()} /> : null}
            {!applicationsQuery.isLoading && (applications?.length ?? 0) === 0 ? (
              <EmptyState title={t("application.mineEmpty")} body={t("application.mineEmptyBody")} />
            ) : null}
            {applications.slice(0, 5).map((application) => (
              <div
                key={application.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium text-slate-800">{application.circular.title}</p>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {application.circular.referenceCode} · {formatMoney(application.circular.salaryAmount, locale)}
                  </p>
                </div>
                <Badge tone={statusTone(application.status)}>{t(statusKey(application.status))}</Badge>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t("tutor.profile")} description={t("tutor.profileHint")} />
          <CardBody className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-slate-600">{t("tutor.profileCompletion")}</span>
              <span className="text-[13px] font-semibold text-slate-800">{tutorProfile?.profileCompletion ?? 0}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-brand-600 transition-all"
                style={{ width: `${tutorProfile?.profileCompletion ?? 0}%` }}
              />
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-3">
              {tutorProfile?.verificationStatus === "VERIFIED" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
              )}
              <div>
                <p className="text-[13px] font-medium text-slate-800">{t(statusKey(tutorProfile?.verificationStatus ?? "NOT_VERIFIED"))}</p>
                <p className="text-[12px] leading-relaxed text-slate-500">{t("tutor.verificationHint")}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/workspace/tutor/profile">
                <Button variant="secondary" size="sm">
                  {t("tutor.profile")}
                </Button>
              </Link>
              <Link to="/workspace/tutor/find">
                <Button size="sm">{t("tutor.findTuitions")}</Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

const profileForm = {
  institution: "",
  department: "",
  degree: "",
  studyYear: "",
  graduationStatus: "",
  experienceYears: "0",
  introduction: "",
  expectedSalary: "",
  maxTravelKm: "",
};

export function TutorProfilePage() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { refresh } = useAuth();
  const [form, setForm] = useState(profileForm);
  const [subjects, setSubjects] = useState("");
  const [classes, setClasses] = useState("");
  const [modes, setModes] = useState<string[]>([]);
  const [languages, setLanguages] = useState("");
  const [availability, setAvailability] = useState("");

  const profileQuery = useQuery({
    queryKey: ["tutor", "profile"],
    queryFn: () => api.get<{ profile: TutorProfile }>("/tutor/profile"),
  });

  useEffect(() => {
    const profile = profileQuery.data?.profile;
    if (!profile) return;
    setForm({
      institution: profile.institution ?? "",
      department: profile.department ?? "",
      degree: profile.degree ?? "",
      studyYear: profile.studyYear ?? "",
      graduationStatus: profile.graduationStatus ?? "",
      experienceYears: String(profile.experienceYears ?? 0),
      introduction: profile.introduction ?? "",
      expectedSalary: profile.expectedSalary ? String(profile.expectedSalary) : "",
      maxTravelKm: "",
    });
    setSubjects(profile.preferredSubjects.join(", "));
    setClasses(profile.preferredClasses.join(", "));
    setModes(profile.teachingModes ?? []);
    setLanguages(profile.languages.join(", "));
    setAvailability(
      Object.entries(profile.availability ?? {})
        .map(([day, slots]) => `${day}: ${(slots as string[]).join(", ")}`)
        .join("; "),
    );
  }, [profileQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.patch<{ profile: TutorProfile }>("/tutor/profile", {
        institution: form.institution || undefined,
        department: form.department || undefined,
        degree: form.degree || undefined,
        studyYear: form.studyYear || undefined,
        graduationStatus: form.graduationStatus || undefined,
        experienceYears: Number(form.experienceYears || 0),
        introduction: form.introduction || undefined,
        expectedSalary: form.expectedSalary ? Number(form.expectedSalary) : null,
        preferredSubjects: subjects
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
        preferredClasses: classes
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
        teachingModes: modes,
        languages: languages
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
        availability: Object.fromEntries(
          availability
            .split(";")
            .map((entry) => entry.split(":").map((part) => part.trim()))
            .filter((parts) => parts.length === 2 && parts[0] && parts[1])
            .map(([day, slots]) => [
              day,
              slots
                .split(",")
                .map((slot) => slot.trim())
                .filter(Boolean),
            ]),
        ),
      }),
    onSuccess: async () => {
      toast.push(t("common.saved"));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tutor", "profile"] }),
        refresh(),
      ]);
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const verificationMutation = useMutation({
    mutationFn: () => api.post("/tutor/verification-request"),
    onSuccess: () => {
      toast.push(t("tutor.verificationPending"));
      void queryClient.invalidateQueries({ queryKey: ["tutor", "profile"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  if (profileQuery.isLoading) return <Spinner label={t("common.loading")} />;

  const profile = profileQuery.data?.profile;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title={t("tutor.profile")} description={t("tutor.profileHint")} />
        <CardBody>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              saveMutation.mutate();
            }}
          >
            <Input
              label={t("tutor.institution")}
              value={form.institution}
              onChange={(event) => setForm({ ...form, institution: event.target.value })}
            />
            <Input
              label={t("tutor.department")}
              value={form.department}
              onChange={(event) => setForm({ ...form, department: event.target.value })}
            />
            <Input
              label={t("tutor.degree")}
              value={form.degree}
              onChange={(event) => setForm({ ...form, degree: event.target.value })}
            />
            <Input
              label={t("tutor.studyYear")}
              value={form.studyYear}
              onChange={(event) => setForm({ ...form, studyYear: event.target.value })}
            />
            <Input
              label={t("tutor.graduationStatus")}
              value={form.graduationStatus}
              onChange={(event) => setForm({ ...form, graduationStatus: event.target.value })}
            />
            <Input
              label={t("tutor.experience")}
              type="number"
              min={0}
              max={60}
              value={form.experienceYears}
              onChange={(event) => setForm({ ...form, experienceYears: event.target.value })}
            />
            <Input
              label={t("tutor.preferredSubjects")}
              hint="Mathematics, Physics, Chemistry"
              value={subjects}
              onChange={(event) => setSubjects(event.target.value)}
            />
            <Input
              label={t("tutor.preferredClasses")}
              hint="SSC, HSC, Admission Test"
              value={classes}
              onChange={(event) => setClasses(event.target.value)}
            />
            <Input
              label={t("tutor.languages")}
              hint="Bangla, English"
              value={languages}
              onChange={(event) => setLanguages(event.target.value)}
            />
            <Input
              label={t("tutor.expectedSalary")}
              type="number"
              min={0}
              value={form.expectedSalary}
              onChange={(event) => setForm({ ...form, expectedSalary: event.target.value })}
            />
            <div className="sm:col-span-2">
              <Select
                label={t("circular.teachingMode")}
                value={modes[0] ?? ""}
                onChange={(event) => setModes(event.target.value ? [event.target.value] : [])}
                placeholder={t("common.none")}
                options={[
                  { value: "HOME", label: "বাসায় টিউশন" },
                  { value: "ONLINE", label: "অনলাইন টিউশন" },
                  { value: "HYBRID", label: "হাইব্রিড টিউশন" },
                ]}
              />
            </div>
            <Textarea
              label={t("tutor.availability")}
              hint={t("tutor.availabilityHint")}
              value={availability}
              onChange={(event) => setAvailability(event.target.value)}
              className="sm:col-span-2"
            />
            <Textarea
              label={t("tutor.introduction")}
              value={form.introduction}
              onChange={(event) => setForm({ ...form, introduction: event.target.value })}
              className="sm:col-span-2"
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
        <CardHeader title={t("tutor.verification")} description={t("tutor.verificationHint")} />
        <CardBody className="flex flex-wrap items-center gap-3">
          <Badge tone={statusTone(profile?.verificationStatus ?? "NOT_VERIFIED")}>
            {t(statusKey(profile?.verificationStatus ?? "NOT_VERIFIED"))}
          </Badge>
          {profile?.verificationStatus !== "VERIFIED" && profile?.verificationStatus !== "PENDING" ? (
            <Button
              variant="secondary"
              loading={verificationMutation.isPending}
              onClick={() => verificationMutation.mutate()}
            >
              {t("tutor.requestVerification")}
            </Button>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}

export function TutorApplicationsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();

  const applicationsQuery = useQuery({
    queryKey: ["tutor", "applications"],
    queryFn: () => api.get<{ applications: Application[] }>("/tutor/applications"),
  });

  const withdrawMutation = useMutation({
    mutationFn: (applicationId: string) => api.post(`/tutor/circulars/${applicationId}/withdraw`),
    onSuccess: () => {
      toast.push(t("application.withdrawn"));
      void queryClient.invalidateQueries({ queryKey: ["tutor", "applications"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  if (applicationsQuery.isLoading) return <Spinner label={t("common.loading")} />;
  if (applicationsQuery.isError) {
    return <ErrorState onRetry={() => void applicationsQuery.refetch()} />;
  }

  const applications = applicationsQuery.data?.applications ?? [];

  return (
    <Card>
      <CardHeader title={t("tutor.myApplications")} description={t("tutor.dashboardSubtitle")} />
      <CardBody className="flex flex-col gap-3">
        {applications.length === 0 ? (
          <EmptyState title={t("application.mineEmpty")} body={t("application.mineEmptyBody")} />
        ) : null}
        {applications.map((application) => (
          <div key={application.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-slate-900">{application.circular.title}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">
                  {application.circular.referenceCode} · {application.circular.district} ·{" "}
                  {formatMoney(application.circular.salaryAmount, locale)} · {formatDate(application.createdAt, locale)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={statusTone(application.status)}>{t(statusKey(application.status))}</Badge>
                {["SUBMITTED", "UNDER_REVIEW"].includes(application.status) ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => withdrawMutation.mutate(application.circularId)}
                  >
                    {t("common.withdraw")}
                  </Button>
                ) : null}
              </div>
            </div>
            {application.coverMessage ? (
              <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[13px] leading-relaxed text-slate-600">
                {application.coverMessage}
              </p>
            ) : null}
            {application.events && application.events.length > 0 ? (
              <details className="mt-2">
                <summary className="cursor-pointer text-[12px] font-medium text-brand-700">
                  {t("application.statusHistory")}
                </summary>
                <ol className="mt-2 flex flex-col gap-1 border-l border-slate-200 pl-3">
                  {application.events.map((event) => (
                    <li key={event.id} className="text-[12px] text-slate-500">
                      <span className="font-medium text-slate-700">{t(statusKey(event.toStatus))}</span> ·{" "}
                      {formatDate(event.createdAt, locale)}
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

export function SavedCircularsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();

  const savedQuery = useQuery({
    queryKey: ["tutor", "saved"],
    queryFn: () => api.get<{ saved: Circular[] }>("/tutor/saved"),
  });

  const removeMutation = useMutation({
    mutationFn: (circularId: string) => api.delete(`/tutor/circulars/${circularId}/save`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["tutor", "saved"] }),
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  if (savedQuery.isLoading) return <Spinner label={t("common.loading")} />;

  const saved = savedQuery.data?.saved ?? [];

  return (
    <Card>
      <CardHeader title={t("tutor.savedCirculars")} />
      <CardBody className="flex flex-col gap-3">
        {saved.length === 0 ? (
          <EmptyState title={t("tutor.savedEmpty")} body={t("tutor.savedEmptyBody")} icon={<Bookmark className="h-5 w-5" aria-hidden="true" />} />
        ) : null}
        {saved.map((circular) => (
          <div
            key={circular.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium text-slate-800">{circular.title}</p>
              <p className="mt-0.5 text-[12px] text-slate-500">
                {circular.referenceCode} · {circular.district} · {formatMoney(circular.salaryAmount, locale)}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => removeMutation.mutate(circular.id)}>
              {t("common.delete")}
            </Button>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

export function TutorFindCircularsPage() {
  const { t } = useTranslation();
  const { activeTenantSlug } = useAuth();
  const [search, setSearch] = useState("");

  const listQuery = useQuery({
    queryKey: ["tutor", "circulars", activeTenantSlug, search],
    queryFn: () =>
      apiGetWithMeta<{ circulars: Circular[] }>(`/public/tenants/${activeTenantSlug}/circulars`, {
        q: search || undefined,
        pageSize: 20,
      }),
    enabled: Boolean(activeTenantSlug),
  });

  return (
    <Card>
      <CardHeader title={t("tutor.findTuitions")} description={t("tutor.dashboardSubtitle")} />
      <CardBody className="flex flex-col gap-4">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("public.searchPlaceholder")}
        />
        {listQuery.isLoading ? <Spinner /> : null}
        {listQuery.isError ? <ErrorState onRetry={() => void listQuery.refetch()} /> : null}
        <div className="flex flex-col gap-3">
          {(listQuery.data?.data.circulars ?? []).map((circular) => (
            <div
              key={circular.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium text-slate-800">{circular.title}</p>
                <p className="mt-0.5 text-[12px] text-slate-500">
                  {circular.referenceCode} · {circular.district} · {formatMoney(circular.salaryAmount, "en")}
                </p>
              </div>
              <Link to={`/agency/${activeTenantSlug}/circulars/${circular.id}`}>
                <Button variant="secondary" size="sm">
                  {t("common.viewDetails")}
                </Button>
              </Link>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

export type { PageMeta };
