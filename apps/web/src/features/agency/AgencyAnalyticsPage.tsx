import { useMemo, useState } from "react";

type Analytics = {
  circulars: { active: number; draft: number; pendingReview: number; paused: number; filled: number; expired: number; total: number };
  applications: { total: number; newSince: number; shortlisted: number; pendingGuardianDecision: number; conversionRate: number; shortlistedRate: number };
  placements: { total: number; confirmed: number; active: number; completed: number; pendingConfirmation: number; newSince: number };
  fees: { outstanding: string; collected: string; billed: string };
  people: { tutors: number; guardians: number };
  lowResponseCirculars: Array<{ id: string; title: string; referenceCode: string; publishedAt: string | null; deadline: string | null }>;
  upcomingFollowUps: Array<{ id: string; followUpAt: string; agreedSalary: string; status: string; tutorProfile: { fullName: string } }>;
  recentActivity: Array<{ id: string; action: string; entityType: string; entityId: string | null; actor: string; createdAt: string }>;
  trends: { applications: Array<{ month: string; count: number }>; placements: Array<{ month: string; count: number }> };
};
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { BarChart3 } from "lucide-react";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { useLocale } from "../../hooks/useLocale";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { ErrorState, Spinner, StatCard } from "../../components/ui/Feedback";
import { Select } from "../../components/ui/Field";

export function AgencyAnalyticsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const [days, setDays] = useState("30");

  const analyticsQuery = useQuery({
    queryKey: ["agency", "analytics", days],
    queryFn: () => api.get<Analytics>(`/agency/analytics?days=${days}`),
  });

  const data = analyticsQuery.data;
  const maxApplications = useMemo(
    () => Math.max(1, ...(data?.trends.applications.map((point) => point.count) ?? [1])),
    [data],
  );

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title={t("agency.analytics")}
          description={t("agency.analyticsSubtitle")}
          action={
            <Select
              value={days}
              onChange={(event) => setDays(event.target.value)}
              options={[
                { value: "30", label: t("agency.last30") },
                { value: "90", label: t("agency.last90") },
                { value: "180", label: t("agency.last180") },
              ]}
            />
          }
        />
        <CardBody className="flex flex-col gap-4">
          {analyticsQuery.isLoading ? <Spinner /> : null}
          {analyticsQuery.isError ? <ErrorState onRetry={() => void analyticsQuery.refetch()} /> : null}
          {data ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label={t("agency.newApplications")} value={data.applications.newSince} />
                <StatCard label={t("agency.conversionRate")} value={`${data.applications.conversionRate}%`} hint={t("agency.conversionHint")} tone="success" />
                <StatCard label={t("agency.totalTutors")} value={data.people.tutors} tone="neutral" />
                <StatCard label={t("agency.totalGuardians")} value={data.people.guardians} tone="neutral" />
              </div>

              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
                  <BarChart3 className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  {t("agency.applicationTrend")}
                </p>
                <div className="flex h-40 items-end gap-2">
                  {data.trends.applications.map((point) => (
                    <div key={point.month} className="flex flex-1 flex-col items-center gap-1">
                      <span className="text-[11px] text-slate-500">{point.count}</span>
                      <div
                        className="w-full rounded-t-md bg-brand-500"
                        style={{ height: `${Math.max(4, (point.count / maxApplications) * 120)}px` }}
                        aria-hidden="true"
                      />
                      <span className="text-[10px] text-slate-400">{point.month}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-[13px] font-semibold text-slate-800">{t("agency.placementTrend")}</p>
                <ul className="flex flex-col gap-1">
                  {data.trends.placements.map((point) => (
                    <li key={point.month} className="flex items-center justify-between border-b border-slate-100 py-1.5 text-[13px]">
                      <span className="text-slate-600">{point.month}</span>
                      <span className="font-medium text-slate-800">{point.count}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="text-[12px] text-slate-500">
                {t("agency.window")}: {formatDate(new Date(Date.now() - Number(days) * 86400000), locale)} –{" "}
                {formatDate(new Date(), locale)}
              </p>
            </>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
