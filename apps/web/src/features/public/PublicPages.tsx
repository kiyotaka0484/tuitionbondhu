import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Briefcase,
  CalendarClock,
  GraduationCap,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { api, ApiError, apiGetWithMeta, setTenantSlug } from "../../lib/api";
import { formatDate, formatMoney, statusKey, curriculumKey, teachingModeKey, daysUntil } from "../../lib/format";
import type { Circular, PublicTutor, TenantBranding } from "../../lib/types";
import { useAuth } from "../../hooks/useAuth";
import { useLocale } from "../../hooks/useLocale";
import { PublicLayout } from "../../components/layout/PublicLayout";
import { Badge, statusTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardBody } from "../../components/ui/Card";
import { EmptyState, ErrorState, Skeleton, Spinner } from "../../components/ui/Feedback";
import { Input, Select } from "../../components/ui/Field";
import { Pagination } from "../../components/ui/Pagination";
import { useToast } from "../../components/ui/Toast";

export function useTenant(slug: string | undefined) {
  return useQuery({
    queryKey: ["tenant", slug],
    queryFn: async () => {
      if (!slug) throw new Error("A tenant slug is required.");
      setTenantSlug(slug);
      const result = await api.get<{ tenant: TenantBranding }>(`/public/tenants/${slug}`);
      return result.tenant;
    },
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
  });
}

function CircularCard({ circular }: { circular: Circular }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const remaining = daysUntil(circular.deadline);

  return (
    <Card className="flex h-full flex-col transition hover:border-brand-200 hover:shadow-sm">
      <CardBody className="flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusTone(circular.status)}>{t(statusKey(circular.status))}</Badge>
          <span className="text-[12px] text-slate-400">{circular.referenceCode}</span>
        </div>
        <div>
          <h3 className="text-[15px] font-semibold leading-snug text-slate-900">{circular.title}</h3>
          <p className="mt-1 text-[13px] text-slate-500">
            {curriculumKey(circular.curriculum)} · {circular.classLevel} · {teachingModeKey(circular.teachingMode)}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
          <div className="flex items-center gap-1.5 text-slate-600">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">
              {circular.locality ? `${circular.locality}, ` : ""}
              {circular.district}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600">
            <Briefcase className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="font-semibold text-slate-800">{formatMoney(circular.salaryAmount, locale)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600">
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">{circular.subjects.join(", ")}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600">
            <CalendarClock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">
              {circular.deadline ? formatDate(circular.deadline, locale) : "—"}
              {remaining !== null && remaining >= 0 ? ` (${remaining}d)` : ""}
            </span>
          </div>
        </dl>
        <div className="mt-auto pt-1">
          <Link to={`/agency/${circular.agency?.slug ?? ""}/circulars/${circular.id}`}>
            <Button variant="secondary" size="sm" className="w-full">
              {t("common.viewDetails")}
            </Button>
          </Link>
        </div>
      </CardBody>
    </Card>
  );
}

export function PortalHomePage() {
  const { t } = useTranslation();
  const { slug = "" } = useParams();
  const tenantQuery = useTenant(slug);
  const tenant = tenantQuery.data ?? null;

  const circularsQuery = useQuery({
    queryKey: ["public", "circulars", slug, "home"],
    queryFn: () => api.get<{ circulars: Circular[] }>(`/public/tenants/${slug}/circulars`, { pageSize: 6 }),
    enabled: Boolean(slug),
  });

  return (
    <PublicLayout tenant={tenant}>
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:py-14">
          <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[12px] font-medium text-brand-700">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {tenant?.name ?? t("app.name")}
              </span>
              <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-4xl">
                {t("public.heroTitle")}
              </h1>
              <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-600">
                {tenant?.portalDescription ?? t("public.heroSubtitle")}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to={`/agency/${slug}/circulars`}>
                  <Button size="lg">{t("public.browseCirculars")}</Button>
                </Link>
                <Link to={`/agency/${slug}/tutors`}>
                  <Button size="lg" variant="secondary">
                    {t("public.browseTutors")}
                  </Button>
                </Link>
              </div>
            </div>

            <Card className="bg-slate-900 text-white">
              <CardBody className="flex flex-col gap-4">
                <p className="text-[13px] font-semibold uppercase tracking-wide text-brand-200">
                  {t("public.howItWorks")}
                </p>
                <ol className="flex flex-col gap-3">
                  {[t("public.step1"), t("public.step2"), t("public.step3")].map((step, index) => (
                    <li key={step} className="flex gap-3 text-[13px] leading-relaxed text-slate-200">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[12px] font-semibold">
                        {index + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
                <p className="border-t border-white/10 pt-3 text-[12px] leading-relaxed text-slate-400">
                  {t("public.noPublicContact")}
                </p>
              </CardBody>
            </Card>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-10">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("public.featured")}</h2>
          <Link
            to={`/agency/${slug}/circulars`}
            className="inline-block py-1 text-[13px] font-medium text-brand-700 hover:underline"
          >
            {t("common.viewAll")}
          </Link>
        </div>

        {circularsQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-48" />
            ))}
          </div>
        ) : circularsQuery.isError ? (
          <ErrorState onRetry={() => void circularsQuery.refetch()} />
        ) : (circularsQuery.data?.circulars.length ?? 0) === 0 ? (
          <Card>
            <EmptyState
              title={t("public.noCirculars")}
              body={t("public.noCircularsBody")}
              icon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
            />
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {circularsQuery.data?.circulars.map((circular) => (
              <CircularCard key={circular.id} circular={circular} />
            ))}
          </div>
        )}
      </section>
    </PublicLayout>
  );
}

export function CircularListPage() {
  const { t } = useTranslation();
  const { slug = "" } = useParams();
  const tenantQuery = useTenant(slug);
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("q") ?? "");

  const page = Number(searchParams.get("page") ?? "1");
  const filters = useMemo(
    () => ({
      q: searchParams.get("q") ?? undefined,
      curriculum: searchParams.get("curriculum") ?? undefined,
      classLevel: searchParams.get("classLevel") ?? undefined,
      division: searchParams.get("division") ?? undefined,
      district: searchParams.get("district") ?? undefined,
      teachingMode: searchParams.get("teachingMode") ?? undefined,
      subject: searchParams.get("subject") ?? undefined,
      minSalary: searchParams.get("minSalary") ?? undefined,
      maxSalary: searchParams.get("maxSalary") ?? undefined,
      sort: searchParams.get("sort") ?? "recent",
    }),
    [searchParams],
  );

  const listQuery = useQuery({
    queryKey: ["public", "circulars", slug, filters, page],
    queryFn: () =>
      apiGetWithMeta<{ circulars: Circular[] }>(`/public/tenants/${slug}/circulars`, {
        ...filters,
        page,
        pageSize: 12,
      }),
    enabled: Boolean(slug),
  });

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setSearchParams(next);
  };

  const divisions = useMemo(() => {
    const unique = new Map<string, string>();
    for (const circular of listQuery.data?.data.circulars ?? []) unique.set(circular.division, circular.division);
    return [...unique.values()];
  }, [listQuery.data]);

  return (
    <PublicLayout tenant={tenantQuery.data ?? null}>
      <div className="mx-auto w-full max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t("nav.circulars")}</h1>
        <p className="mt-1 text-[13px] text-slate-500">
          {listQuery.data?.meta?.total ?? 0} {t("public.circularsFound")}
        </p>

        <Card className="mt-5">
          <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <form
              className="lg:col-span-2"
              onSubmit={(event) => {
                event.preventDefault();
                update("q", search.trim());
              }}
            >
              <label htmlFor="circular-search" className="sr-only">
                {t("common.search")}
              </label>
              <div className="flex gap-2">
                <Input
                  id="circular-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("public.searchPlaceholder")}
                />
                <Button type="submit" icon={<Search className="h-4 w-4" aria-hidden="true" />}>
                  {t("common.search")}
                </Button>
              </div>
            </form>
            <Select
              label={t("public.sortBy")}
              value={filters.sort}
              onChange={(event) => update("sort", event.target.value)}
              options={[
                { value: "recent", label: t("public.sortRecent") },
                { value: "salary_asc", label: t("public.sortSalaryAsc") },
                { value: "salary_desc", label: t("public.sortSalaryDesc") },
                { value: "deadline", label: t("public.sortDeadline") },
              ]}
            />
            <Select
              label={t("public.filterCurriculum")}
              value={filters.curriculum ?? ""}
              onChange={(event) => update("curriculum", event.target.value)}
              placeholder={t("common.all")}
              options={[
                { value: "BANGLA_MEDIUM", label: curriculumKey("BANGLA_MEDIUM") },
                { value: "ENGLISH_VERSION", label: curriculumKey("ENGLISH_VERSION") },
                { value: "ENGLISH_MEDIUM", label: curriculumKey("ENGLISH_MEDIUM") },
                { value: "MADRASA", label: curriculumKey("MADRASA") },
                { value: "UNIVERSITY", label: curriculumKey("UNIVERSITY") },
              ]}
            />
            <Select
              label={t("public.filterMode")}
              value={filters.teachingMode ?? ""}
              onChange={(event) => update("teachingMode", event.target.value)}
              placeholder={t("common.all")}
              options={[
                { value: "HOME", label: teachingModeKey("HOME") },
                { value: "ONLINE", label: teachingModeKey("ONLINE") },
                { value: "HYBRID", label: teachingModeKey("HYBRID") },
              ]}
            />
            <Select
              label={t("public.filterDivision")}
              value={filters.division ?? ""}
              onChange={(event) => update("division", event.target.value)}
              placeholder={t("common.all")}
              options={divisions.map((division) => ({ value: division, label: division }))}
            />
            <Input
              label={t("public.filterSalaryMin")}
              type="number"
              inputMode="numeric"
              min={0}
              value={filters.minSalary ?? ""}
              onChange={(event) => update("minSalary", event.target.value)}
            />
            <Input
              label={t("public.filterSalaryMax")}
              type="number"
              inputMode="numeric"
              min={0}
              value={filters.maxSalary ?? ""}
              onChange={(event) => update("maxSalary", event.target.value)}
            />
          </CardBody>
        </Card>

        {listQuery.isLoading ? <Spinner label={t("common.loading")} /> : null}
        {listQuery.isError ? <ErrorState onRetry={() => void listQuery.refetch()} /> : null}

        {(listQuery.data?.data.circulars.length ?? 0) === 0 ? (
          <Card className="mt-5">
            <EmptyState title={t("circular.emptyFiltered")} body={t("circular.emptyFilteredBody")} />
          </Card>
        ) : (
          <>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {listQuery.data?.data.circulars.map((circular) => (
                <CircularCard key={circular.id} circular={circular} />
              ))}
            </div>
            <Card className="mt-5">
              <Pagination
                page={listQuery.data?.meta?.page ?? 1}
                totalPages={listQuery.data?.meta?.totalPages ?? 1}
                total={listQuery.data?.meta?.total ?? 0}
                onChange={(next) => update("page", String(next))}
                label={t("public.circularsFound")}
              />
            </Card>
          </>
        )}
        <p className="mt-6 text-[12px] text-slate-500">{t("public.noPublicContact")}</p>
      </div>
    </PublicLayout>
  );
}

export function CircularDetailPage() {
  const { t } = useTranslation();
  const { slug = "", id = "" } = useParams();
  const locale = useLocale();
  const { user, setActiveTenant } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [coverMessage, setCoverMessage] = useState("");

  const tenantQuery = useTenant(slug);
  const circularQuery = useQuery({
    queryKey: ["public", "circular", id],
    queryFn: () => api.get<{ circular: Circular }>(`/public/circulars/${id}`),
    enabled: Boolean(id),
  });

  const applyMutation = useMutation({
    mutationFn: () => api.post(`/tutor/circulars/${id}/apply`, { coverMessage }),
    onSuccess: () => {
      toast.push(t("application.statusChanged"));
      void queryClient.invalidateQueries({ queryKey: ["tutor", "applications"] });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const saveMutation = useMutation({
    mutationFn: () => api.post(`/tutor/circulars/${id}/save`),
    onSuccess: () => toast.push(t("public.saved")),
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const circular = circularQuery.data?.circular;

  return (
    <PublicLayout tenant={tenantQuery.data ?? null}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8">
        {circularQuery.isLoading ? <Spinner label={t("common.loading")} /> : null}
        {circularQuery.isError ? <ErrorState onRetry={() => void circularQuery.refetch()} /> : null}

        {circular ? (
          <div className="grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
            <Card>
              <CardBody className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone(circular.status)}>{t(statusKey(circular.status))}</Badge>
                  <span className="text-[12px] text-slate-400">{circular.referenceCode}</span>
                </div>
                <h1 className="text-2xl font-semibold leading-tight tracking-tight text-slate-900">
                  {circular.title}
                </h1>

                <dl className="grid gap-3 sm:grid-cols-2">
                  <Detail label={t("public.subjects")} value={circular.subjects.join(", ")} />
                  <Detail label={t("circular.classLevel")} value={circular.classLevel} />
                  <Detail label={t("circular.curriculum")} value={curriculumKey(circular.curriculum)} />
                  <Detail label={t("circular.teachingMode")} value={teachingModeKey(circular.teachingMode)} />
                  <Detail
                    label={t("public.location")}
                    value={`${circular.locality ? `${circular.locality}, ` : ""}${circular.district}, ${circular.division}`}
                  />
                  <Detail
                    label={t("public.schedule")}
                    value={`${circular.daysPerWeek} ${t("public.daysPerWeek")} · ${circular.minutesPerSession} ${t("public.minutesPerSession")}`}
                  />
                  <Detail label={t("public.startDate")} value={formatDate(circular.preferredStartDate, locale)} />
                  <Detail label={t("public.deadline")} value={formatDate(circular.deadline, locale)} />
                </dl>

                {circular.specialRequirements ? (
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">
                      {t("public.specialRequirements")}
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-slate-700">{circular.specialRequirements}</p>
                  </div>
                ) : null}

                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-[12px] leading-relaxed text-slate-600">
                  {t("public.noPublicContact")}
                </p>
              </CardBody>
            </Card>

            <div className="flex flex-col gap-4">
              <Card>
                <CardBody className="flex flex-col gap-3">
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">{t("public.salary")}</p>
                  <p className="text-3xl font-semibold tracking-tight text-slate-900">
                    {formatMoney(circular.salaryAmount, locale)}
                  </p>
                  <p className="text-[12px] text-slate-500">per month</p>

                  <div className="mt-2 rounded-xl border border-slate-200 p-3">
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">
                      {t("public.agencyFee")}
                    </p>
                    <p className="mt-1 text-[13px] font-medium text-slate-800">
                      {circular.agencyFeeDisclosure === "NOT_DISCLOSED"
                        ? t("public.agencyFeeNotDisclosed")
                        : `${formatMoney(circular.agencyFeeAmount ?? 0, locale)}`}
                    </p>
                    {circular.agencyFeeNote ? (
                      <p className="mt-1 text-[12px] leading-relaxed text-slate-500">{circular.agencyFeeNote}</p>
                    ) : (
                      <p className="mt-1 text-[12px] leading-relaxed text-slate-500">{t("public.agencyFeeNote")}</p>
                    )}
                  </div>

                  {user ? (
                    <div className="flex flex-col gap-2">
                      <label htmlFor="cover" className="text-[13px] font-medium text-slate-700">
                        {t("application.coverMessage")}
                      </label>
                      <textarea
                        id="cover"
                        value={coverMessage}
                        onChange={(event) => setCoverMessage(event.target.value)}
                        rows={4}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-2 focus:outline-brand-500/40"
                        placeholder={t("application.coverMessageHint")}
                      />
                      <Button
                        loading={applyMutation.isPending}
                        onClick={() => applyMutation.mutate()}
                        icon={<GraduationCap className="h-4 w-4" aria-hidden="true" />}
                      >
                        {t("public.applyNow")}
                      </Button>
                      <Button
                        variant="secondary"
                        loading={saveMutation.isPending}
                        onClick={() => {
                          setActiveTenant(slug);
                          saveMutation.mutate();
                        }}
                        icon={<BookOpen className="h-4 w-4" aria-hidden="true" />}
                      >
                        {t("public.saveCircular")}
                      </Button>
                    </div>
                  ) : (
                    <Link to={`/login?next=/agency/${slug}/circulars/${id}`}>
                      <Button className="w-full">{t("public.applyFirst")}</Button>
                    </Link>
                  )}
                </CardBody>
              </Card>

              {circular.agency ? (
                <Card>
                  <CardBody>
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">
                      {t("nav.about")}
                    </p>
                    <p className="mt-1 text-[14px] font-semibold text-slate-900">{circular.agency.name}</p>
                    <Link
                      to={`/agency/${circular.agency.slug}/about`}
                      className="mt-2 inline-block py-1 text-[13px] font-medium text-brand-700 hover:underline"
                    >
                      {t("common.learnMore")}
                    </Link>
                  </CardBody>
                </Card>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </PublicLayout>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-[13px] text-slate-800">{value}</dd>
    </div>
  );
}

export function TutorDirectoryPage() {
  const { t } = useTranslation();
  const { slug = "" } = useParams();
  const tenantQuery = useTenant(slug);
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get("page") ?? "1");
  const query = searchParams.get("q") ?? "";
  const [search, setSearch] = useState(query);

  const directoryQuery = useQuery({
    queryKey: ["public", "tutors", slug, query, page],
    queryFn: () =>
      apiGetWithMeta<{ tutors: PublicTutor[]; directoryEnabled: boolean }>(`/public/tenants/${slug}/tutors`, {
        q: query || undefined,
        page,
        pageSize: 12,
      }),
    enabled: Boolean(slug),
  });

  return (
    <PublicLayout tenant={tenantQuery.data ?? null}>
      <div className="mx-auto w-full max-w-6xl px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t("public.tutorDirectoryTitle")}</h1>
        <p className="mt-1 text-[13px] text-slate-500">{t("public.tutorDirectorySubtitle")}</p>

        <form
          className="mt-5 flex max-w-lg gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const next = new URLSearchParams(searchParams);
            if (search) next.set("q", search);
            else next.delete("q");
            setSearchParams(next);
          }}
        >
          <label htmlFor="tutor-search" className="sr-only">
            {t("common.search")}
          </label>
          <Input
            id="tutor-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("public.searchPlaceholder")}
          />
          <Button type="submit" icon={<Search className="h-4 w-4" aria-hidden="true" />}>
            {t("common.search")}
          </Button>
        </form>

        {directoryQuery.isLoading ? <Spinner label={t("common.loading")} /> : null}
        {directoryQuery.isError ? <ErrorState onRetry={() => void directoryQuery.refetch()} /> : null}

        {directoryQuery.data && !directoryQuery.data.data.directoryEnabled ? (
          <Card className="mt-5">
            <EmptyState title={t("public.noCirculars")} body={t("public.tutorDirectorySubtitle")} />
          </Card>
        ) : null}

        {directoryQuery.data?.data.directoryEnabled ? (
          (directoryQuery.data.data.tutors.length ?? 0) === 0 ? (
            <Card className="mt-5">
              <EmptyState title={t("public.noCirculars")} body={t("public.tutorDirectorySubtitle")} />
            </Card>
          ) : (
            <>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {directoryQuery.data.data.tutors.map((tutor) => (
                  <Card key={tutor.id}>
                    <CardBody className="flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[15px] font-semibold text-slate-900">{tutor.fullName}</h3>
                        <Badge tone={tutor.verificationStatus === "VERIFIED" ? "success" : "neutral"}>
                          {tutor.verificationStatus === "VERIFIED" ? (
                            <>
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              {t("public.verified")}
                            </>
                          ) : tutor.verificationStatus === "PENDING" ? (
                            t("public.verificationPending")
                          ) : (
                            t("public.notVerified")
                          )}
                        </Badge>
                      </div>
                      <p className="text-[13px] text-slate-500">
                        {tutor.institution ?? ""} {tutor.department ? `· ${tutor.department}` : ""}
                      </p>
                      <p className="text-[12px] text-slate-500">{tutor.preferredSubjects.slice(0, 4).join(", ")}</p>
                      <p className="text-[12px] text-slate-500">{tutor.preferredClasses.slice(0, 3).join(", ")}</p>
                    </CardBody>
                  </Card>
                ))}
              </div>
              <Card className="mt-5">
                <Pagination
                  page={directoryQuery.data.meta?.page ?? 1}
                  totalPages={directoryQuery.data.meta?.totalPages ?? 1}
                  total={directoryQuery.data.meta?.total ?? 0}
                  onChange={(next) => {
                    const params = new URLSearchParams(searchParams);
                    params.set("page", String(next));
                    setSearchParams(params);
                  }}
                  label={t("public.tutorDirectoryTitle")}
                />
              </Card>
            </>
          )
        ) : null}
      </div>
    </PublicLayout>
  );
}

export function AgencyInfoPage({ mode }: { mode: "about" | "contact" }) {
  const { t } = useTranslation();
  const { slug = "" } = useParams();
  const tenantQuery = useTenant(slug);
  const tenant = tenantQuery.data ?? null;

  return (
    <PublicLayout tenant={tenant}>
      <div className="mx-auto w-full max-w-4xl px-4 py-8">
        {tenantQuery.isLoading ? <Spinner label={t("common.loading")} /> : null}
        {tenant ? (
          <Card>
            <CardBody className="flex flex-col gap-4">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {mode === "about" ? t("public.aboutTitle") : t("public.contactTitle")}
              </h1>
              {mode === "about" ? (
                <>
                  <p className="text-[14px] leading-relaxed text-slate-700">
                    {tenant.portalDescription ?? t("app.description")}
                  </p>
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">
                      {t("public.tuitionCategories")}
                    </p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {tenant.tuitionCategories.map((category) => (
                        <li key={category.en}>
                          <Badge tone="brand">{category.en}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">
                      {t("public.serviceAreas")}
                    </p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {tenant.serviceAreas.map((area) => (
                        <li key={`${area.division}-${area.district}`}>
                          <Badge tone="neutral">
                            {area.division} · {area.district}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-3 text-[14px] text-slate-700">
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <a href={`tel:${tenant.contactPhone}`} className="hover:text-brand-700">
                      {tenant.contactPhone}
                    </a>
                  </p>
                  <p className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <a href={`mailto:${tenant.contactEmail}`} className="hover:text-brand-700">
                      {tenant.contactEmail}
                    </a>
                  </p>
                </div>
              )}
            </CardBody>
          </Card>
        ) : null}
      </div>
    </PublicLayout>
  );
}
