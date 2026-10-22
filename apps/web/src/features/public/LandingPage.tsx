import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowDownRight, ArrowRight, BadgeCheck, BookOpen, BriefcaseBusiness, Check,
  ClipboardCheck, GraduationCap, HandCoins, LayoutDashboard, Menu, ShieldCheck,
  Users, Wallet, Workflow, X,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { LanguageSwitcher } from "../../components/layout/LanguageSwitcher";
import { BrandMark } from "../../components/layout/BrandMark";
import { Button } from "../../components/ui/Button";
import { Card, CardBody } from "../../components/ui/Card";
import { Spinner } from "../../components/ui/Feedback";

type Agency = {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  portalTitle: string;
  portalDescription: string | null;
  defaultLocale: string;
};

const features = [
  { icon: BookOpen, title: "landing.featureCircularsTitle", body: "landing.featureCircularsBody" },
  { icon: ClipboardCheck, title: "landing.featureApplicationsTitle", body: "landing.featureApplicationsBody" },
  { icon: GraduationCap, title: "landing.featureTutorsTitle", body: "landing.featureTutorsBody" },
  { icon: Workflow, title: "landing.featurePlacementsTitle", body: "landing.featurePlacementsBody" },
  { icon: Wallet, title: "landing.featureFeesTitle", body: "landing.featureFeesBody" },
  { icon: Users, title: "landing.featureTeamTitle", body: "landing.featureTeamBody" },
];
const workflow = [
  { number: "01", title: "landing.stepOneTitle", body: "landing.stepOneBody" },
  { number: "02", title: "landing.stepTwoTitle", body: "landing.stepTwoBody" },
  { number: "03", title: "landing.stepThreeTitle", body: "landing.stepThreeBody" },
  { number: "04", title: "landing.stepFourTitle", body: "landing.stepFourBody" },
];

export function LandingPage() {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const agenciesQuery = useQuery({
    queryKey: ["public", "agencies"],
    queryFn: () => api.get<{ agencies: Agency[] }>("/public/agencies"),
    retry: 1,
  });
  const demo = (
    <Link to="/login" onClick={() => setMenuOpen(false)} className="group inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-teal-900/10 transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
      {t("landing.liveDemo")} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );

  return (
    <div className="tb-landing min-h-dvh overflow-hidden bg-white text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-3.5 lg:px-8">
          <Link to="/" aria-label={t("app.name")} className="shrink-0"><BrandMark name={t("app.name")} /></Link>
          <nav className="hidden items-center gap-7 md:flex" aria-label={t("landing.primaryNavigation")}>
            <a href="#features" className="text-sm font-medium text-slate-600 transition-colors hover:text-teal-800">{t("landing.features")}</a>
            <a href="#how-it-works" className="text-sm font-medium text-slate-600 transition-colors hover:text-teal-800">{t("landing.howItWorks")}</a>
            <a href="#privacy" className="text-sm font-medium text-slate-600 transition-colors hover:text-teal-800">{t("landing.privacy")}</a>
          </nav>
          <div className="hidden items-center gap-3 md:flex">
            <LanguageSwitcher compact />
            <Link to="/login"><Button variant="secondary" size="sm">{t("common.signIn")}</Button></Link>
            {demo}
          </div>
          <div className="flex items-center gap-2 md:hidden">
            <LanguageSwitcher compact />
            <button type="button" className="rounded-xl border border-slate-200 p-2.5 text-slate-700" aria-label={menuOpen ? t("nav.closeMenu") : t("nav.menu")} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menuOpen ? <nav className="border-t border-slate-100 bg-white px-5 py-4 md:hidden" aria-label={t("landing.mobileNavigation")}>
          <div className="mx-auto flex max-w-7xl flex-col gap-1">
            <a href="#features" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">{t("landing.features")}</a>
            <a href="#how-it-works" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">{t("landing.howItWorks")}</a>
            <a href="#privacy" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">{t("landing.privacy")}</a>
            <Link to="/login" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-semibold text-teal-800">{t("landing.liveDemo")}</Link>
          </div>
        </nav> : null}
      </header>

      <main>
        <section className="relative isolate">
          <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
            <div className="tb-hero-orb absolute -right-32 -top-24 h-[28rem] w-[28rem] rounded-full bg-teal-100/70 blur-3xl" />
            <div className="absolute -left-24 top-48 h-72 w-72 rounded-full bg-amber-100/60 blur-3xl" />
          </div>
          <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-5 pb-16 pt-14 sm:pt-20 lg:grid-cols-[0.92fr_1.08fr] lg:gap-14 lg:px-8 lg:pb-24 lg:pt-24">
            <div className="relative z-10">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/85 px-3.5 py-2 text-xs font-semibold tracking-wide text-teal-800 shadow-sm"><span className="h-2 w-2 rounded-full bg-teal-600" />{t("landing.eyebrow")}</div>
              <h1 className="max-w-2xl text-[2.6rem] font-semibold leading-[1.08] tracking-[-0.045em] text-slate-950 sm:text-5xl lg:text-[3.65rem]">{t("landing.heroTitle")} <span className="text-teal-700">{t("landing.heroAccent")}</span></h1>
              <p className="mt-6 max-w-xl text-base leading-8 text-slate-600 sm:text-lg">{t("landing.heroBody")}</p>
              <div className="mt-8 flex flex-wrap items-center gap-3">{demo}<a href="#features" className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-white hover:text-teal-800">{t("landing.exploreFeatures")} <ArrowDownRight className="h-4 w-4" aria-hidden="true" /></a></div>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-teal-700" />{t("landing.builtForBangladesh")}</span>
                <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-teal-700" />{t("landing.englishBangla")}</span>
                <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-teal-700" />{t("landing.bdtReady")}</span>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-2xl lg:max-w-none">
              <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-teal-100/80 via-white to-amber-100/70 blur-xl" aria-hidden="true" />
              <div className="tb-dashboard-preview relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10">
                <div className="flex items-center justify-between border-b border-slate-100 bg-white px-4 py-3.5 sm:px-5">
                  <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white"><LayoutDashboard className="h-4 w-4" aria-hidden="true" /></div><div><p className="text-sm font-semibold text-slate-900">{t("landing.previewTitle")}</p><p className="mt-0.5 text-[11px] text-slate-500">{t("landing.previewSubtitle")}</p></div></div>
                  <span className="rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-semibold text-teal-800">{t("landing.previewBadge")}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 bg-slate-50/80 p-4 sm:grid-cols-3 sm:p-5">
                  <PreviewMetric icon={<BookOpen className="h-4 w-4" />} label={t("landing.metricCirculars")} />
                  <PreviewMetric icon={<ClipboardCheck className="h-4 w-4" />} label={t("landing.metricApplications")} />
                  <PreviewMetric icon={<BriefcaseBusiness className="h-4 w-4" />} label={t("landing.metricPlacements")} />
                </div>
                <div className="grid gap-4 p-4 sm:grid-cols-[1.15fr_0.85fr] sm:p-5">
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-2"><div><p className="text-xs font-semibold text-slate-800">{t("landing.previewPipeline")}</p><p className="mt-1 text-[10px] text-slate-500">{t("landing.previewPipelineSub")}</p></div><span className="rounded-lg bg-slate-100 p-2 text-slate-500"><Workflow className="h-4 w-4" /></span></div>
                    <div className="mt-5 space-y-4">
                      <PreviewRow title={t("landing.previewRowOne")} subtitle={t("landing.previewRowOneSub")} status={t("landing.previewStatusReview")} tone="amber" />
                      <PreviewRow title={t("landing.previewRowTwo")} subtitle={t("landing.previewRowTwoSub")} status={t("landing.previewStatusPublished")} tone="teal" />
                      <PreviewRow title={t("landing.previewRowThree")} subtitle={t("landing.previewRowThreeSub")} status={t("landing.previewStatusActive")} tone="blue" />
                    </div>
                  </div>
                  <div className="flex flex-col gap-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-slate-700"><HandCoins className="h-4 w-4 text-teal-700" /><p className="text-xs font-semibold">{t("landing.previewFees")}</p></div><div className="mt-4 flex h-20 items-end justify-between gap-2"><div className="h-12 flex-1 rounded-t-md bg-teal-200" /><div className="h-16 flex-1 rounded-t-md bg-teal-500" /><div className="h-10 flex-1 rounded-t-md bg-amber-300" /><div className="h-20 flex-1 rounded-t-md bg-teal-700" /></div><p className="mt-3 text-[10px] leading-relaxed text-slate-500">{t("landing.previewFeesSub")}</p></div>
                    <div className="rounded-xl border border-teal-100 bg-teal-50/80 p-4"><div className="flex items-start gap-3"><div className="rounded-lg bg-white p-2 text-teal-700 shadow-sm"><ShieldCheck className="h-4 w-4" /></div><div><p className="text-xs font-semibold text-teal-950">{t("landing.previewPrivacyTitle")}</p><p className="mt-1 text-[11px] leading-relaxed text-teal-900/75">{t("landing.previewPrivacyBody")}</p></div></div></div>
                  </div>
                </div>
                <div className="border-t border-slate-100 px-4 py-3 text-center text-[10px] text-slate-400 sm:px-5">{t("landing.previewDisclaimer")}</div>
              </div>
              <div className="absolute -bottom-5 -left-3 hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg sm:flex lg:-left-7"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-50 text-amber-700"><BadgeCheck className="h-4 w-4" /></span><span className="text-xs font-semibold text-slate-700">{t("landing.previewPill")}</span></div>
            </div>
          </div>
        </section>

        <section id="features" className="scroll-mt-24 border-y border-slate-100 bg-slate-50/80 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-5 lg:px-8"><div className="mx-auto max-w-2xl text-center"><p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">{t("landing.featuresEyebrow")}</p><h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-4xl">{t("landing.featuresTitle")}</h2><p className="mt-4 text-base leading-7 text-slate-600">{t("landing.featuresBody")}</p></div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-14 lg:grid-cols-3">{features.map(({ icon: Icon, title, body }) => <article key={title} className="tb-feature-card group rounded-2xl border border-slate-200/90 bg-white p-6 transition duration-200 hover:-translate-y-1 hover:border-teal-200 hover:shadow-xl hover:shadow-slate-900/5 sm:p-7"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800 transition-colors group-hover:bg-teal-700 group-hover:text-white"><Icon className="h-5 w-5" aria-hidden="true" /></div><h3 className="mt-5 text-base font-semibold tracking-tight text-slate-900">{t(title)}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{t(body)}</p><div className="mt-5 flex items-center gap-2 text-xs font-semibold text-teal-800">{t("landing.designedForDailyWork")}<ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" aria-hidden="true" /></div></article>)}</div>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-24 py-16 sm:py-20"><div className="mx-auto grid w-full max-w-7xl gap-10 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:px-8"><div className="max-w-lg"><p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">{t("landing.workflowEyebrow")}</p><h2 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-4xl">{t("landing.workflowTitle")}</h2><p className="mt-4 text-base leading-7 text-slate-600">{t("landing.workflowBody")}</p><div className="mt-7">{demo}</div></div><div className="grid gap-3 sm:grid-cols-2">{workflow.map((item) => <article key={item.number} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><span className="font-mono text-sm font-semibold text-teal-700">{item.number}</span><h3 className="mt-4 text-base font-semibold text-slate-900">{t(item.title)}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{t(item.body)}</p></article>)}</div></div></section>

        <section id="privacy" className="scroll-mt-24 border-y border-slate-100 bg-[#f4f8f7] py-14 sm:py-16"><div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 md:flex-row md:items-center md:justify-between lg:px-8"><div className="flex max-w-3xl items-start gap-4"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-teal-800 shadow-sm ring-1 ring-teal-100"><ShieldCheck className="h-6 w-6" aria-hidden="true" /></div><div><h2 className="text-xl font-semibold tracking-tight text-slate-950">{t("landing.privacyTitle")}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{t("landing.privacyBody")}</p><Link to="/privacy" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:text-teal-950">{t("landing.readPrivacy")} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></div></div><div className="shrink-0">{demo}</div></div></section>

        {agenciesQuery.data?.agencies.length ? <section className="py-14 sm:py-16"><div className="mx-auto w-full max-w-7xl px-5 lg:px-8"><div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">{t("landing.agenciesEyebrow")}</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{t("nav.tenants")}</h2></div><p className="text-sm text-slate-500">{t("public.featured")}</p></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{agenciesQuery.data.agencies.map((agency) => <Card key={agency.id} className="transition hover:border-teal-200 hover:shadow-md"><CardBody className="flex flex-col gap-3"><BrandMark name={agency.portalTitle || agency.name} logoUrl={agency.logoUrl} primaryColor={agency.primaryColor} />{agency.portalDescription ? <p className="text-sm leading-6 text-slate-600">{agency.portalDescription}</p> : null}<Link to={`/agency/${agency.slug}`} className="mt-auto"><Button variant="secondary" size="sm" className="w-full" icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}>{t("public.browseCirculars")}</Button></Link></CardBody></Card>)}</div></div></section> : agenciesQuery.isLoading ? <div className="py-8"><Spinner label={t("common.loading")} /></div> : null}

        <section className="px-5 py-14 sm:py-20"><div className="mx-auto flex w-full max-w-7xl flex-col items-start justify-between gap-6 rounded-3xl bg-slate-950 px-6 py-9 text-white sm:px-10 sm:py-12 lg:flex-row lg:items-center lg:px-14"><div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-300">{t("landing.finalEyebrow")}</p><h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">{t("landing.finalTitle")}</h2><p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">{t("landing.finalBody")}</p></div><div className="shrink-0">{demo}</div></div></section>
      </main>

      <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 py-8 sm:flex-row sm:items-center sm:justify-between lg:px-8"><div><Link to="/" className="inline-flex"><BrandMark name={t("app.name")} /></Link><p className="mt-2 max-w-md text-xs leading-5 text-slate-500">{t("app.description")}</p></div><div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm"><a href="#features" className="text-slate-600 hover:text-teal-800">{t("landing.features")}</a><a href="#how-it-works" className="text-slate-600 hover:text-teal-800">{t("landing.howItWorks")}</a><Link to="/privacy" className="text-slate-600 hover:text-teal-800">{t("nav.privacy")}</Link><Link to="/terms" className="text-slate-600 hover:text-teal-800">{t("nav.terms")}</Link><Link to="/login" className="font-semibold text-teal-800 hover:text-teal-950">{t("landing.liveDemo")}</Link></div></div><div className="border-t border-slate-100"><div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-5 py-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between lg:px-8"><span>© {new Date().getFullYear()} {t("app.name")}</span><span>{t("landing.footerNote")}</span></div></div></footer>
    </div>
  );
}

function PreviewMetric({ icon, label }: { icon: ReactNode; label: string }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-3.5"><div className="flex items-center justify-between gap-2"><span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</span><span className="text-teal-700">{icon}</span></div><div className="mt-4 h-2 w-3/5 rounded-full bg-slate-200" /><div className="mt-2 h-1.5 w-2/5 rounded-full bg-slate-100" /></div>;
}

function PreviewRow({ title, subtitle, status, tone }: { title: string; subtitle: string; status: string; tone: "amber" | "teal" | "blue" }) {
  const tones = { amber: "bg-amber-50 text-amber-800", teal: "bg-teal-50 text-teal-800", blue: "bg-blue-50 text-blue-800" };
  return <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 last:border-0 last:pb-0"><div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-800">{title}</p><p className="mt-1 truncate text-[10px] text-slate-500">{subtitle}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold ${tones[tone]}`}>{status}</span></div>;
}
