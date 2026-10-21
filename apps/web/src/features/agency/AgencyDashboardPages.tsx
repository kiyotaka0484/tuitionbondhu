import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, FileText, UserCheck, Wallet } from "lucide-react";
import { api } from "../../lib/api";
import { formatDate, formatMoney } from "../../lib/format";
import { useLocale } from "../../hooks/useLocale";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { EmptyState, ErrorState, Spinner, StatCard } from "../../components/ui/Feedback";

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

export function AgencyDashboardPage() {
  const { t } = useTranslation();
  const locale = useLocale();

  const analyticsQuery = useQuery({
    queryKey: ["agency", "analytics"],
    queryFn: () => api.get<Analytics>("/agency/analytics"),
  });

  const data = analyticsQuery.data;

  if (analyticsQuery.isLoading) return <Spinner label={t("common.loading")} />;
  if (analyticsQuery.isError) return <ErrorState onRetry={() => void analyticsQuery.refetch()} />;
  if (!data) return <EmptyState title={t("agency.dashboardEmpty")} body={t("agency.dashboardEmptyBody")} />;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("agency.activeCirculars")} value={data.circulars.active} icon={<FileText className="h-4 w-4" aria-hidden="true" />} />
        <StatCard label={t("agency.newApplications")} value={data.applications.newSince} tone="warning" icon={<ClipboardList className="h-4 w-4" aria-hidden="true" />} />
        <StatCard label={t("agency.activePlacements")} value={data.placements.active} tone="success" icon={<UserCheck className="h-4 w-4" aria-hidden="true" />} />
        <StatCard
          label={t("agency.outstandingFees")}
          value={formatMoney(data.fees.outstanding, locale)}
          tone="neutral"
          icon={<Wallet className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("agency.lowResponse")} description={t("agency.lowResponseBody")} />
          <CardBody className="flex flex-col gap-2">
            {data.lowResponseCirculars.length === 0 ? (
              <EmptyState title={t("empty.title")} body={t("empty.body")} />
            ) : null}
            {data.lowResponseCirculars.map((circular) => (
              <Link
                key={circular.id}
                to={`/workspace/agency/circulars?focus=${circular.id}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-[13px] text-slate-700 hover:border-brand-300"
              >
                <span className="min-w-0 truncate">{circular.title}</span>
                <span className="shrink-0 text-[12px] text-slate-400">{circular.referenceCode}</span>
              </Link>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t("agency.upcomingFollowUps")} />
          <CardBody className="flex flex-col gap-2">
            {data.upcomingFollowUps.length === 0 ? (
              <EmptyState title={t("agency.noFollowUps")} body={t("empty.body")} />
            ) : null}
            {data.upcomingFollowUps.map((placement) => (
              <div
                key={placement.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-[13px]"
              >
                <span className="min-w-0 truncate text-slate-700">{placement.tutorProfile.fullName}</span>
                <span className="shrink-0 text-[12px] text-slate-500">{formatDate(placement.followUpAt, locale)}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("agency.recentActivity")} />
        <CardBody className="flex flex-col gap-1.5">
          {data.recentActivity.length === 0 ? <EmptyState title={t("empty.title")} body={t("empty.body")} /> : null}
          {data.recentActivity.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 last:border-0">
              <span className="text-[13px] text-slate-700">{entry.action.replace(/[._]/g, " ")}</span>
              <span className="text-[12px] text-slate-400">
                {entry.actor} · {formatDate(entry.createdAt, locale)}
              </span>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
