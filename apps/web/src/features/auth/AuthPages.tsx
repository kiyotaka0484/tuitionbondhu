import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { KeyRound, LogIn, Mail, ShieldCheck, UserPlus } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import { useAuth } from "../../hooks/useAuth";
import { Button } from "../../components/ui/Button";
import { Card, CardBody, CardHeader } from "../../components/ui/Card";
import { Input, Select } from "../../components/ui/Field";
import { useToast } from "../../components/ui/Toast";
import { LanguageSwitcher } from "../../components/layout/LanguageSwitcher";

function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="flex items-center justify-between px-4 py-3">
        <Link to="/" className="text-[15px] font-semibold tracking-tight text-slate-900">
          TuitionBondhu
        </Link>
        <LanguageSwitcher compact />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-6">
        <div className="w-full max-w-md">
          <Card>
            <CardHeader title={title} description={subtitle} headingLevel="h1" />
            <CardBody>{children}</CardBody>
          </Card>
          {footer ? <div className="mt-4 text-center text-[13px] text-slate-600">{footer}</div> : null}
        </div>
      </main>
    </div>
  );
}

const loginSchema = z.object({
  email: z.string().trim().min(1, "Enter your email address.").email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { t } = useTranslation();
  const { login, user, memberships, setActiveTenant } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const mutation = useMutation({
    mutationFn: (values: LoginValues) => login(values.email, values.password),
    onSuccess: () => {
      toast.push(t("auth.welcome"));
      // The destination must be derived from the authenticated account. A
      // stale deep link can point a platform administrator at the agency
      // shell, where the API correctly rejects agency-only requests.
      navigate("/workspace");
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  useEffect(() => {
    if (user && memberships.length > 0) {
      setActiveTenant(memberships[0].tenant.slug);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  return (
    <AuthShell
      title={t("auth.welcome")}
      subtitle={t("auth.welcomeSubtitle")}
      footer={
        <span>
          {t("auth.noAccount")}{" "}
          <Link to="/register" className="font-medium text-brand-700 hover:underline">
            {t("auth.register")}
          </Link>
        </span>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        noValidate
      >
        <Input
          label={t("auth.email")}
          type="email"
          autoComplete="email"
          required
          error={form.formState.errors.email?.message}
          {...form.register("email")}
        />
        <Input
          label={t("auth.password")}
          type="password"
          autoComplete="current-password"
          required
          error={form.formState.errors.password?.message}
          {...form.register("password")}
        />
        <Button type="submit" loading={mutation.isPending} icon={<LogIn className="h-4 w-4" aria-hidden="true" />}>
          {mutation.isPending ? t("auth.loggingIn") : t("auth.login")}
        </Button>
        <Link
          to="/forgot-password"
          className="inline-block py-1 text-center text-[13px] font-medium text-brand-700 hover:underline"
        >
          {t("auth.forgotPassword")}
        </Link>
      </form>

      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {t("auth.demoAccounts")}
        </p>
        <p className="mt-1 text-[12px] text-slate-500">{t("auth.demoHint")}</p>
        <ul className="mt-2 space-y-1 text-[12px] text-slate-600">
          <li>owner@shonno.tuitionbondhu.test</li>
          <li>staff@shonno.tuitionbondhu.test</li>
          <li>tutor.nusrat@tuitionbondhu.test</li>
          <li>guardian.salman@tuitionbondhu.test</li>
          <li>admin@tuitionbondhu.test</li>
        </ul>
        <p className="mt-1.5 text-[12px] text-slate-500">
          Password: <code className="rounded bg-white px-1 py-0.5 text-[11px]">DemoPass123!</code>
        </p>
      </div>
    </AuthShell>
  );
}

const registerSchema = z
  .object({
    accountType: z.enum(["TUTOR", "GUARDIAN", "AGENCY_OWNER"]),
    fullName: z.string().trim().min(2, "Enter your full name.").max(120),
    email: z.string().trim().min(1, "Enter your email address.").email("Enter a valid email address."),
    phone: z
      .string()
      .trim()
      .optional()
      .refine(
        (value) => !value || /^(?:\+?88)?0?1[3-9]\d{8}$/.test(value.replace(/[\s\-()]/g, "")),
        "Enter a valid Bangladesh mobile number.",
      ),
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .regex(/[A-Za-z]/, "Include at least one letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirmPassword: z.string().min(1, "Confirm your password."),
    agencyName: z.string().trim().optional(),
    agencySlug: z.string().trim().optional(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "The two passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((values) => values.accountType !== "AGENCY_OWNER" || Boolean(values.agencyName && values.agencySlug), {
    message: "Agency details are required.",
    path: ["agencyName"],
  });

type RegisterValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { t } = useTranslation();
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      accountType: "TUTOR",
      fullName: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
      agencyName: "",
      agencySlug: "",
    },
  });

  const accountType = form.watch("accountType");

  const mutation = useMutation({
    mutationFn: (values: RegisterValues) => {
      const payload: Record<string, unknown> = {
        accountType: values.accountType,
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        phone: values.phone || undefined,
      };
      if (values.accountType === "AGENCY_OWNER") {
        payload.agency = {
          name: values.agencyName,
          slug: values.agencySlug,
        };
      }
      return registerAccount(payload);
    },
    onSuccess: () => {
      toast.push(t("auth.registering"));
      navigate("/workspace");
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  return (
    <AuthShell
      title={t("auth.registerTitle")}
      subtitle={t("auth.registerSubtitle")}
      footer={
        <span>
          {t("auth.haveAccount")}{" "}
          <Link to="/login" className="font-medium text-brand-700 hover:underline">
            {t("auth.login")}
          </Link>
        </span>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))} noValidate>
        <Select
          label={t("auth.accountType")}
          options={[
            { value: "TUTOR", label: t("auth.asTutor") },
            { value: "GUARDIAN", label: t("auth.asGuardian") },
            { value: "AGENCY_OWNER", label: t("auth.asAgency") },
          ]}
          error={form.formState.errors.accountType?.message}
          {...form.register("accountType")}
        />
        <Input
          label={t("auth.fullName")}
          required
          error={form.formState.errors.fullName?.message}
          {...form.register("fullName")}
        />
        <Input
          label={t("auth.email")}
          type="email"
          autoComplete="email"
          required
          error={form.formState.errors.email?.message}
          {...form.register("email")}
        />
        <Input
          label={t("auth.phone")}
          type="tel"
          placeholder="01712345678"
          hint={t("auth.phoneHint")}
          error={form.formState.errors.phone?.message}
          {...form.register("phone")}
        />
        {accountType === "AGENCY_OWNER" ? (
          <>
            <Input
              label={t("auth.agencyName")}
              required
              error={form.formState.errors.agencyName?.message}
              {...form.register("agencyName")}
            />
            <Input
              label={t("auth.agencySlug")}
              required
              hint={t("auth.agencySlugHint")}
              error={form.formState.errors.agencySlug?.message}
              {...form.register("agencySlug")}
            />
          </>
        ) : null}
        <Input
          label={t("auth.password")}
          type="password"
          autoComplete="new-password"
          required
          hint={t("auth.passwordHint")}
          error={form.formState.errors.password?.message}
          {...form.register("password")}
        />
        <Input
          label={t("auth.confirmPassword")}
          type="password"
          autoComplete="new-password"
          required
          error={form.formState.errors.confirmPassword?.message}
          {...form.register("confirmPassword")}
        />
        <Button type="submit" loading={mutation.isPending} icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}>
          {mutation.isPending ? t("auth.registering") : t("auth.register")}
        </Button>
      </form>
    </AuthShell>
  );
}

const forgotSchema = z.object({ email: z.string().trim().min(1).email("Enter a valid email address.") });

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [sent, setSent] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);

  const form = useForm<z.infer<typeof forgotSchema>>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });

  const mutation = useMutation({
    mutationFn: async (values: { email: string }) => {
      const result = await api.post<{ sent: boolean; devLink?: string }>("/auth/forgot-password", values);
      return result;
    },
    onSuccess: (result) => {
      setSent(true);
      setDevLink(result.devLink ?? null);
      toast.push(t("auth.forgotSent"));
    },
    onError: () => toast.push(t("auth.forgotSent")),
  });

  return (
    <AuthShell
      title={t("auth.forgotTitle")}
      subtitle={t("auth.forgotSubtitle")}
      footer={
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          {t("auth.login")}
        </Link>
      }
    >
      {sent ? (
        <div className="flex flex-col gap-3">
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-[13px] text-emerald-800">
            {t("auth.forgotSent")}
          </p>
          {devLink ? (
            <a
              href={devLink}
              className="rounded-xl border border-dashed border-slate-300 px-3.5 py-3 text-[12px] break-all text-brand-700 hover:underline"
            >
              Development link: {devLink}
            </a>
          ) : null}
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))} noValidate>
          <Input
            label={t("auth.email")}
            type="email"
            required
            error={form.formState.errors.email?.message}
            {...form.register("email")}
          />
          <Button type="submit" loading={mutation.isPending} icon={<Mail className="h-4 w-4" aria-hidden="true" />}>
            {t("auth.sendResetLink")}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .regex(/[A-Za-z]/, "Include at least one letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "The two passwords do not match.",
    path: ["confirmPassword"],
  });

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [done, setDone] = useState(false);

  const form = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof resetSchema>) =>
      api.post("/auth/reset-password", { token, password: values.password }),
    onSuccess: () => {
      setDone(true);
      toast.push(t("auth.resetDone"));
      window.setTimeout(() => navigate("/login"), 1500);
    },
    onError: (error) => {
      toast.push(error instanceof ApiError ? error.message : t("error.generic"), "error");
    },
  });

  return (
    <AuthShell title={t("auth.resetTitle")} subtitle={t("auth.resetSubtitle")}>
      {done ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-[13px] text-emerald-800">
          {t("auth.resetDone")}
        </p>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))} noValidate>
          <Input
            label={t("auth.newPassword")}
            type="password"
            required
            hint={t("auth.passwordHint")}
            error={form.formState.errors.password?.message}
            {...form.register("password")}
          />
          <Input
            label={t("auth.confirmPassword")}
            type="password"
            required
            error={form.formState.errors.confirmPassword?.message}
            {...form.register("confirmPassword")}
          />
          <Button type="submit" loading={mutation.isPending} icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}>
            {t("auth.resetPassword")}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

export function VerifyEmailPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [state, setState] = useState<"pending" | "done" | "error">("pending");

  useEffect(() => {
    if (!token) {
      setState("error");
      return;
    }
    api
      .post("/auth/verify-email", { token })
      .then(() => setState("done"))
      .catch(() => setState("error"));
  }, [token]);

  return (
    <AuthShell title={t("auth.verifyTitle")} subtitle={t("auth.verifyPending")}>
      {state === "done" ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-[13px] text-emerald-800">
          {t("auth.verifyDone")}
        </p>
      ) : state === "error" ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-700">
          {t("error.generic")}
        </p>
      ) : (
        <p className="text-sm text-slate-500">{t("common.loading")}</p>
      )}
    </AuthShell>
  );
}
