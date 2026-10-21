import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, GraduationCap, ShieldCheck } from "lucide-react";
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

export function LandingPage() {
  const { t } = useTranslation();

  const agenciesQuery = useQuery({
    queryKey: ["public", "agencies"],
    queryFn: () => api.get<{ agencies: Agency[] }>("/public/agencies"),
  });

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <BrandMark name={t("app.name")} />
          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <Link to="/login">
              <Button variant="secondary" size="sm">
                {t("common.signIn")}
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-4xl">
            {t("app.tagline")}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-600">{t("app.description")}</p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link to="/register">
              <Button>{t("common.signUp")}</Button>
            </Link>
            <Link to="/login">
              <Button variant="secondary">{t("common.signIn")}</Button>
            </Link>
          </div>
        </div>

        <section className="mt-10">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{t("nav.tenants")}</h2>
          <p className="mt-1 text-[13px] text-slate-500">{t("public.featured")}</p>

          {agenciesQuery.isLoading ? <Spinner label={t("common.loading")} /> : null}

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(agenciesQuery.data?.agencies ?? []).map((agency) => (
              <Card key={agency.id} className="transition hover:border-brand-200 hover:shadow-sm">
                <CardBody className="flex flex-col gap-3">
                  <BrandMark name={agency.portalTitle || agency.name} logoUrl={agency.logoUrl} primaryColor={agency.primaryColor} />
                  {agency.portalDescription ? (
                    <p className="line-clamp-3 text-[13px] leading-relaxed text-slate-600">{agency.portalDescription}</p>
                  ) : null}
                  <Link to={`/agency/${agency.slug}`}>
                    <Button variant="secondary" size="sm" className="w-full" icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}>
                      {t("public.browseCirculars")}
                    </Button>
                  </Link>
                </CardBody>
              </Card>
            ))}
          </div>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-3">
          <Card>
            <CardBody className="flex flex-col gap-2">
              <Building2 className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <p className="text-[14px] font-semibold text-slate-900">{t("nav.branding")}</p>
              <p className="text-[13px] leading-relaxed text-slate-600">{t("agency.brandingSubtitle")}</p>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex flex-col gap-2">
              <GraduationCap className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <p className="text-[14px] font-semibold text-slate-900">{t("application.list")}</p>
              <p className="text-[13px] leading-relaxed text-slate-600">{t("application.emptyBody")}</p>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex flex-col gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <p className="text-[14px] font-semibold text-slate-900">{t("public.privacyTitle")}</p>
              <p className="text-[13px] leading-relaxed text-slate-600">{t("guardian.contactNotice")}</p>
            </CardBody>
          </Card>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-[12px] text-slate-500">
          <span>{t("app.name")}</span>
          <div className="flex gap-4">
            <Link to="/privacy" className="inline-block py-1 hover:text-brand-700">
              {t("nav.privacy")}
            </Link>
            <Link to="/terms" className="inline-block py-1 hover:text-brand-700">
              {t("nav.terms")}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
