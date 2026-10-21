import type { NextFunction, Request, Response } from "express";
import { hashSecret, safeEqual } from "../lib/crypto.js";
import { readCsrfToken } from "../lib/cookies.js";
import { forbidden } from "../lib/errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Double submit cookie protection for cookie authenticated requests.
 *
 * The CSRF token is derived from the session token and stored hashed on the
 * session row, so an attacker cannot forge it from another origin. Requests
 * that authenticate with an `Authorization: Bearer` header are not vulnerable
 * to CSRF and are skipped.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  if (req.headers.authorization?.startsWith("Bearer ")) {
    next();
    return;
  }

  const auth = req.auth;
  if (!auth) {
    // Unauthenticated state-changing endpoints (login, register, password
    // reset) are protected by rate limiting and by not being cookie based.
    next();
    return;
  }

  const token = readCsrfToken(req);
  if (!token || !auth.session.csrfTokenHash) {
    next(forbidden("The CSRF token is missing or invalid. Reload the page and try again."));
    return;
  }

  const provided = hashSecret(token);
  if (!safeEqual(provided, auth.session.csrfTokenHash)) {
    next(forbidden("The CSRF token is missing or invalid. Reload the page and try again."));
    return;
  }

  next();
}
