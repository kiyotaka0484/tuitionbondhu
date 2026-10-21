import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, Download, ShieldCheck, Trash2 } from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { formatDateTime } from "../../lib/format";
import type { AppNotification } from "../../lib/types";
import { useAuth } from "../../hooks/useAuth";
import { useLocale } from "../../hooks/useLocale";
import { Button } from "../../components/ui/Button";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { EmptyState, ErrorState, Spinner } from "../../components/ui/Feedback";
import { Input } from "../../components/ui/Field";
import { useToast } from "../../components/ui/Toast";

export function NotificationsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();

  const notificationsQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<{ notifications: AppNotification[]; unread: number }>("/notifications"),
  });

  const readMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const readAllMutation = useMutation({
    mutationFn: () => api.post("/notifications/read-all"),
    onSuccess: () => {
      toast.push(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const notifications = notificationsQuery.data?.notifications ?? [];

  return (
    <Card>
      <CardHeader
        title={t("notification.list")}
        description={t("notification.emptyBody")}
        action={
          <Button variant="secondary" size="sm" onClick={() => readAllMutation.mutate()}>
            {t("notification.markAllRead")}
          </Button>
        }
      />
      <CardBody className="flex flex-col gap-2">
        {notificationsQuery.isLoading ? <Spinner /> : null}
        {notificationsQuery.isError ? <ErrorState onRetry={() => void notificationsQuery.refetch()} /> : null}
        {notifications.length === 0 ? (
          <EmptyState title={t("notification.empty")} body={t("notification.emptyBody")} icon={<Bell className="h-5 w-5" aria-hidden="true" />} />
        ) : null}
        {notifications.map((notification) => (
          <div
            key={notification.id}
            className={`rounded-xl border px-3.5 py-3 ${
              notification.readAt ? "border-slate-200" : "border-brand-200 bg-brand-50/50"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-slate-900">{notification.title}</p>
                {notification.message ? (
                  <p className="mt-0.5 text-[12px] leading-relaxed text-slate-600">{notification.message}</p>
                ) : null}
                <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(notification.createdAt, locale)}</p>
              </div>
              <div className="flex items-center gap-2">
                {!notification.readAt ? (
                  <Button size="sm" variant="ghost" onClick={() => readMutation.mutate(notification.id)}>
                    {t("common.save")}
                  </Button>
                ) : null}
                {notification.link ? (
                  <Link to={notification.link} className="text-[12px] font-medium text-brand-700 hover:underline">
                    {t("common.viewDetails")}
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

export function AccountSettingsPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { user, refresh } = useAuth();
  const [profile, setProfile] = useState({
    fullName: user?.fullName ?? "",
    phone: user?.phone ?? "",
    preferredLocale: user?.preferredLocale ?? "bn",
  });
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });

  const profileMutation = useMutation({
    mutationFn: () =>
      api.patch("/auth/me", {
        fullName: profile.fullName,
        phone: profile.phone || undefined,
        preferredLocale: profile.preferredLocale,
      }),
    onSuccess: async () => {
      toast.push(t("common.saved"));
      await refresh();
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () => api.post("/auth/change-password", passwords),
    onSuccess: () => {
      toast.push(t("auth.passwordChanged"));
      setPasswords({ currentPassword: "", newPassword: "" });
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  const privacyMutation = useMutation({
    mutationFn: (path: string) => api.post(path),
    onSuccess: () => toast.push(t("common.saved")),
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title={t("nav.settings")} />
        <CardBody>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              profileMutation.mutate();
            }}
          >
            <Input
              label={t("auth.fullName")}
              value={profile.fullName}
              onChange={(event) => setProfile({ ...profile, fullName: event.target.value })}
            />
            <Input
              label={t("auth.phone")}
              value={profile.phone}
              onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
              hint={t("auth.phoneHint")}
            />
            <Input label={t("auth.email")} value={user?.email ?? ""} disabled />
            <div>
              <p className="text-[13px] font-medium text-slate-700">{t("common.language")}</p>
              <div className="mt-1.5 flex gap-2">
                {(["bn", "en"] as const).map((code) => (
                  <Button
                    key={code}
                    type="button"
                    variant={profile.preferredLocale === code ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => setProfile({ ...profile, preferredLocale: code })}
                  >
                    {code === "bn" ? "বাংলা" : "English"}
                  </Button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" loading={profileMutation.isPending}>
                {profileMutation.isPending ? t("common.saving") : t("common.save")}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("auth.newPassword")} description={t("auth.passwordHint")} />
        <CardBody>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              passwordMutation.mutate();
            }}
          >
            <Input
              label={t("auth.currentPassword")}
              type="password"
              required
              value={passwords.currentPassword}
              onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
            />
            <Input
              label={t("auth.newPassword")}
              type="password"
              required
              value={passwords.newPassword}
              onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
            />
            <div className="sm:col-span-2">
              <Button type="submit" loading={passwordMutation.isPending}>
                {passwordMutation.isPending ? t("common.saving") : t("common.save")}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Privacy" description={t("guardian.contactNotice")} />
        <CardBody className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => privacyMutation.mutate("/tutor/export-request")}
            icon={<Download className="h-4 w-4" aria-hidden="true" />}
          >
            Request a data export
          </Button>
          <Button
            variant="secondary"
            onClick={() => privacyMutation.mutate("/tutor/deletion-request")}
            icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
          >
            Request account deletion
          </Button>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="flex items-start gap-2.5 text-[12px] leading-relaxed text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {t("public.languageNote")} {t("public.noPublicContact")}
          </span>
        </CardBody>
      </Card>
    </div>
  );
}
