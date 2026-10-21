import pino from "pino";
import { env, isProduction } from "../config/env.js";

/**
 * Structured logger with redaction of the values that must never reach a log
 * file: passwords, tokens and session cookies.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: "tuitionbondhu-api" },
  redact: {
    paths: [
      "req.headers.cookie",
      "req.headers.authorization",
      "req.headers['x-csrf-token']",
      "res.headers['set-cookie']",
      "*.password",
      "*.passwordHash",
      "*.token",
      "*.sessionToken",
      "*.tokenHash",
      "*.passwordResetToken",
      "*.body.password",
      "*.body.currentPassword",
      "*.body.newPassword",
    ],
    censor: "[redacted]",
  },
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino/file",
          options: { destination: 1 },
        },
      }),
});
