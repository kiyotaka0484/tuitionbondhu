import type { ReactNode } from "react";

type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

const tones: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  brand: "bg-brand-50 text-brand-700 ring-brand-200",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-rose-50 text-rose-700 ring-rose-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
};

export function Badge({
  children,
  tone = "neutral",
  className = "",
  "data-testid": testId,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-medium ring-1 ring-inset ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** Maps a workflow status to a consistent colour across the interface. */
export function statusTone(status: string): Tone {
  switch (status) {
    case "PUBLISHED":
    case "ACTIVE":
    case "CONFIRMED":
    case "PAID":
    case "APPROVED":
    case "VERIFIED":
      return "success";
    case "PENDING_REVIEW":
    case "UNDER_REVIEW":
    case "SHORTLISTED":
    case "PENDING":
    case "AGREED":
    case "IN_REVIEW":
    case "PENDING_VERIFICATION":
      return "warning";
    case "REJECTED":
    case "CANCELLED":
    case "EXPIRED":
    case "DISPUTED":
    case "SUSPENDED":
      return "danger";
    case "FILLED":
    case "COMPLETED":
    case "RESOLVED":
    case "PLACEMENT_CONFIRMED":
    case "SELECTED":
      return "info";
    case "DRAFT":
    case "PAUSED":
    case "SUBMITTED":
    case "OPEN":
      return "neutral";
    default:
      return "neutral";
  }
}
