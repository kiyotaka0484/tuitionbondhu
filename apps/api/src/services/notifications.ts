import type { NotificationType } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { logger } from "../lib/logger.js";
import { sendMail } from "./mailer.js";
import { env } from "../config/env.js";

type Template = {
  en: (params: Record<string, string | number>) => string;
  bn: (params: Record<string, string | number>) => string;
};

const templates: Record<NotificationType, Template> = {
  APPLICATION_RECEIVED: {
    en: (p) => `New application for "${p.circularTitle}"`,
    bn: (p) => `"${p.circularTitle}" সার্কুলারে নতুন আবেদন এসেছে`,
  },
  APPLICATION_STATUS_CHANGED: {
    en: (p) => `Your application moved to ${p.status}`,
    bn: (p) => `আপনার আবেদনের অবস্থা পরিবর্তিত হয়েছে: ${p.status}`,
  },
  SHORTLISTED: {
    en: (p) => `You were shortlisted for "${p.circularTitle}"`,
    bn: (p) => `"${p.circularTitle}" সার্কুলারে আপনাকে সংক্ষিপ্ত তালিকায় রাখা হয়েছে`,
  },
  INTERVIEW_SCHEDULED: {
    en: (p) => `Discussion scheduled for "${p.circularTitle}"`,
    bn: (p) => `"${p.circularTitle}" সার্কুলারে আলোচনার সময় নির্ধারিত হয়েছে`,
  },
  PLACEMENT_CONFIRMED: {
    en: (p) => `Tuition confirmed for "${p.circularTitle}"`,
    bn: (p) => `"${p.circularTitle}" টিউশন নিশ্চিত হয়েছে`,
  },
  PLACEMENT_UPDATED: {
    en: (p) => `The placement for "${p.circularTitle}" was updated`,
    bn: (p) => `"${p.circularTitle}" সার্কুলারের টিউশন নিশ্চিতকরণের তথ্য পরিবর্তিত হয়েছে`,
  },
  CIRCULAR_PUBLISHED: {
    en: (p) => `"${p.circularTitle}" is now live`,
    bn: (p) => `"${p.circularTitle}" সার্কুলার প্রকাশিত হয়েছে`,
  },
  CIRCULAR_EXPIRING: {
    en: (p) => `"${p.circularTitle}" closes soon`,
    bn: (p) => `"${p.circularTitle}" সার্কুলারের আবেদনের সময় শেষ হচ্ছে`,
  },
  CIRCULAR_EXPIRED: {
    en: (p) => `"${p.circularTitle}" has expired`,
    bn: (p) => `"${p.circularTitle}" সার্কুলারের মেয়াদ শেষ হয়েছে`,
  },
  FEE_STATUS_CHANGED: {
    en: (p) => `Media fee status changed to ${p.status}`,
    bn: (p) => `মিডিয়া ফির অবস্থা পরিবর্তিত হয়েছে: ${p.status}`,
  },
  MODERATION_ACTION: {
    en: (p) => `A moderation decision affects your account: ${p.status}`,
    bn: (p) => `আপনার অ্যাকাউন্ট সম্পর্কে মডারেশন সিদ্ধান্ত: ${p.status}`,
  },
  ACCOUNT_SECURITY: {
    en: (p) => `Security alert: ${p.message}`,
    bn: (p) => `নিরাপত্তা সতর্কতা: ${p.message}`,
  },
  ANNOUNCEMENT: {
    en: (p) => String(p.message ?? "Announcement"),
    bn: (p) => String(p.message ?? "ঘোষণা"),
  },
};

export type NotifyInput = {
  userId: string;
  tenantId?: string | null;
  type: NotificationType;
  link?: string | null;
  params?: Record<string, string | number>;
  /** Skip the email attempt (used for purely operational notifications). */
  inAppOnly?: boolean;
};

/**
 * Creates an in-app notification and records the delivery attempt.
 *
 * Email delivery is attempted only when a provider is configured; otherwise
 * the delivery attempt is recorded as SKIPPED so nothing ever claims an
 * email was sent when it was not.
 */
export async function notify(input: NotifyInput): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, email: true, preferredLocale: true },
    });
    if (!user) return;

    const locale = user.preferredLocale === "en" ? "en" : "bn";
    const template = templates[input.type];
    const params = input.params ?? {};
    const title = template ? template[locale](params) : String(input.type);
    const message = template
      ? template[locale === "en" ? "bn" : "en"](params)
      : "";

    const notification = await prisma.notification.create({
      data: {
        userId: user.id,
        tenantId: input.tenantId ?? null,
        type: input.type,
        title,
        message,
        link: input.link ?? null,
      },
    });

    await prisma.notificationDelivery.create({
      data: {
        notificationId: notification.id,
        channel: "IN_APP",
        status: "SENT",
        detail: "Stored in the in-app notification centre.",
      },
    });

    if (!input.inAppOnly && env.EMAIL_PROVIDER === "smtp") {
      const result = await sendMail({
        to: user.email,
        subject: title,
        text: `${title}\n\n${message}`,
      });
      await prisma.notificationDelivery.create({
        data: {
          notificationId: notification.id,
          channel: "EMAIL",
          status: result.delivered ? "SENT" : "FAILED",
          detail: result.detail,
        },
      });
    } else if (!input.inAppOnly) {
      await prisma.notificationDelivery.create({
        data: {
          notificationId: notification.id,
          channel: "EMAIL",
          status: "SKIPPED",
          detail: "No email provider is configured. The message exists only in the app.",
        },
      });
    }
  } catch (error) {
    logger.error({ err: error, type: input.type }, "failed to create notification");
  }
}

export async function notifyMany(inputs: NotifyInput[]): Promise<void> {
  for (const input of inputs) {
    await notify(input);
  }
}
