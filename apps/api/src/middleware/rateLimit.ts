import rateLimit, { ipKeyGenerator, type RateLimitRequestHandler } from "express-rate-limit";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { tooManyRequests } from "../lib/errors.js";

const shared = {
  standardHeaders: "draft-7" as const,
  legacyHeaders: false,
  handler: (_req: Request, _res: Response, next: NextFunction) => next(tooManyRequests()),
};

export const generalLimiter: RateLimitRequestHandler = rateLimit({
  ...shared,
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
});

export type LimiterKeyBuilder = (req: { body?: unknown }) => string;

/**
 * Authentication endpoints get a much tighter budget, and the limit is keyed
 * by IP plus the submitted email so one attacker cannot lock out every
 * account on a shared address and one account cannot be brute forced.
 */
export function authLimiter(keyBy: LimiterKeyBuilder = () => ""): RateLimitRequestHandler {
  return rateLimit({
    ...shared,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.AUTH_RATE_LIMIT_MAX,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
      // ipKeyGenerator normalises IPv6 addresses so a single client cannot
      // rotate through addresses to bypass the limit.
      const ip = ipKeyGenerator(req.ip ?? req.socket.remoteAddress ?? "unknown");
      return `${ip}:${keyBy(req)}`;
    },
  });
}

export const loginLimiter = (keyBy: LimiterKeyBuilder = () => ""): RateLimitRequestHandler =>
  authLimiter(keyBy);

export const passwordResetLimiter = authLimiter((req) => {
  const body = req.body as { email?: string } | undefined;
  return typeof body?.email === "string" ? body.email.toLowerCase() : "";
});
