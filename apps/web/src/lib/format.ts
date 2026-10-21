/**
 * Formatting helpers for Bangladesh.
 *
 * Money is always Bangladeshi Taka and is rendered with the taka sign.
 * Dates use the Asia/Dhaka time zone regardless of where the browser is.
 */

/**
 * The English interface uses Latin digits and the taka sign, and the Bangla
 * interface uses Bangla digits. The `en-BD` locale is avoided on purpose:
 * CLDR maps it to the Bangla numbering system, which would put Bangla
 * digits in the English interface.
 */
const BDT_FORMAT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "BDT",
  currencyDisplay: "narrowSymbol",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

const BDT_COMPACT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "BDT",
  currencyDisplay: "narrowSymbol",
  maximumFractionDigits: 0,
});

const PLAIN = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Dhaka",
});
export const TIME_ZONE = "Asia/Dhaka";

export function formatMoney(value: string | number | null | undefined, locale: "en" | "bn" = "en"): string {
  if (value === null || value === undefined || value === "") return locale === "bn" ? "৳০" : "৳0";
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return locale === "bn" ? "৳০" : "৳0";
  if (locale === "bn") {
    return new Intl.NumberFormat("bn-BD", {
      style: "currency",
      currency: "BDT",
      currencyDisplay: "symbol",
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    }).format(amount);
  }
  return BDT_FORMAT.format(amount);
}

export function formatMoneyCompact(value: string | number | null | undefined): string {
  const amount = typeof value === "number" ? value : Number(value ?? 0);
  if (!Number.isFinite(amount)) return BDT_COMPACT.format(0);
  return BDT_COMPACT.format(amount);
}

export function formatNumber(value: number | string | null | undefined): string {
  const amount = typeof value === "number" ? value : Number(value ?? 0);
  if (!Number.isFinite(amount)) return PLAIN.format(0);
  return PLAIN.format(amount);
}

export function formatDate(value: string | Date | null | undefined, locale: "en" | "bn" = "en"): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  if (locale === "bn") {
    return new Intl.DateTimeFormat("bn-BD", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: TIME_ZONE,
    }).format(date);
  }
  return DATE_FORMAT.format(date);
}

export function formatDateTime(value: string | Date | null | undefined, locale: "en" | "bn" = "en"): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  if (locale === "bn") {
    return new Intl.DateTimeFormat("bn-BD", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: TIME_ZONE,
    }).format(date);
  }
  return DATE_TIME_FORMAT.format(date);
}

export function daysUntil(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

/** Localised label for a stored enum value. */
export function statusKey(value: string): string {
  const map: Record<string, string> = {
    DRAFT: "status.draft",
    PENDING_REVIEW: "status.pendingReview",
    PUBLISHED: "status.published",
    PAUSED: "status.paused",
    FILLED: "status.filled",
    EXPIRED: "status.expired",
    CANCELLED: "status.cancelled",
    REJECTED: "status.rejected",
    SUBMITTED: "status.submitted",
    UNDER_REVIEW: "status.underReview",
    SHORTLISTED: "status.shortlisted",
    INTERVIEW_SCHEDULED: "status.interviewScheduled",
    GUARDIAN_REVIEW: "status.guardianReview",
    SELECTED: "status.selected",
    WITHDRAWN: "status.withdrawn",
    PLACEMENT_CONFIRMED: "status.placementConfirmed",
    PENDING_CONFIRMATION: "status.pendingConfirmation",
    CONFIRMED: "status.confirmed",
    ACTIVE: "status.active",
    COMPLETED: "status.completed",
    REPLACEMENT_REQUESTED: "status.replacementRequested",
    PENDING: "status.pending",
    AGREED: "status.agreed",
    PAID: "status.paid",
    WAIVED: "status.waived",
    DISPUTED: "status.disputed",
    OPEN: "status.open",
    IN_REVIEW: "status.inReview",
    RESOLVED: "status.resolved",
    DISMISSED: "status.dismissed",
    IN_PROGRESS: "status.inProgress",
    MATCHING: "guardian.statusMatching",
    MATCHED: "guardian.statusMatched",
    CLOSED: "guardian.statusClosed",
    NOT_VERIFIED: "public.notVerified",
    PENDING_VERIFICATION: "public.verificationPending",
  };
  return map[value] ?? value;
}

export function curriculumKey(value: string): string {
  const map: Record<string, string> = {
    BANGLA_MEDIUM: "বাংলা মাধ্যম",
    ENGLISH_VERSION: "ইংরেজি ভার্সন",
    ENGLISH_MEDIUM: "ইংরেজি মাধ্যম",
    MADRASA: "মাদ্রাসা",
    UNIVERSITY: "বিশ্ববিদ্যালয়",
    OTHER: "অন্যান্য",
  };
  return map[value] ?? value;
}

export function teachingModeKey(value: string): string {
  const map: Record<string, string> = {
    HOME: "বাসায় টিউশন",
    ONLINE: "অনলাইন টিউশন",
    HYBRID: "হাইব্রিড টিউশন",
  };
  return map[value] ?? value;
}
