import { env, isProduction } from "../config/env.js";
import { logger } from "../lib/logger.js";

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type MailResult = {
  delivered: boolean;
  provider: "log" | "smtp";
  detail: string;
};

/**
 * Mail delivery.
 *
 * The application never claims a message was sent unless a provider actually
 * confirmed it. With EMAIL_PROVIDER=log the message body is written to the
 * server log, which is only allowed outside production - the production
 * configuration check refuses to boot with the log provider.
 */
export async function sendMail(message: MailMessage): Promise<MailResult> {
  if (env.EMAIL_PROVIDER === "smtp" && env.SMTP_HOST) {
    try {
      const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM } = env;
      const nodemailer = await import("nodemailer").catch(() => null);
      if (!nodemailer) {
        return { delivered: false, provider: "smtp", detail: "nodemailer is not installed" };
      }
      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: SMTP_SECURE,
        ...(SMTP_USER ? { auth: { user: SMTP_USER, pass: SMTP_PASSWORD } } : {}),
      });
      await transporter.sendMail({ from: EMAIL_FROM, to: message.to, subject: message.subject, text: message.text, html: message.html });
      return { delivered: true, provider: "smtp", detail: "accepted by the SMTP server" };
    } catch (error) {
      logger.error({ err: error, to: message.to }, "mail delivery failed");
      return {
        delivered: false,
        provider: "smtp",
        detail: error instanceof Error ? error.message : "unknown error",
      };
    }
  }

  if (isProduction) {
    return { delivered: false, provider: "log", detail: "no mail provider configured" };
  }

  logger.info(
    { to: message.to, subject: message.subject, body: message.text },
    "[mail:log] no SMTP provider configured - the message was NOT delivered by email",
  );
  return { delivered: false, provider: "log", detail: "logged locally, not delivered" };
}
