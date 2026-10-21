import type { Request, Response } from "express";
import { COOKIE_NAMES, env } from "../config/env.js";

const baseCookie = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax" as const,
  path: "/",
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
};

export function setSessionCookies(res: Response, sessionToken: string, csrfToken: string): void {
  const maxAge = env.SESSION_TTL_HOURS * 60 * 60 * 1000;
  res.cookie(COOKIE_NAMES.session, sessionToken, { ...baseCookie, maxAge });
  // The CSRF cookie is intentionally readable by JavaScript: the browser sends
  // its value back in the X-CSRF-Token header and the server compares it with
  // the hash stored on the session row.
  res.cookie(COOKIE_NAMES.csrf, csrfToken, {
    ...baseCookie,
    httpOnly: false,
    maxAge,
  });
}

export function clearSessionCookies(res: Response): void {
  res.clearCookie(COOKIE_NAMES.session, { ...baseCookie });
  res.clearCookie(COOKIE_NAMES.csrf, { ...baseCookie, httpOnly: false });
}

export function readSessionToken(req: Request): string | undefined {
  const fromCookie = (req.cookies as Record<string, string> | undefined)?.[COOKIE_NAMES.session];
  if (fromCookie) return fromCookie;
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) return header.slice(7).trim();
  return undefined;
}

/**
 * Reads the CSRF token from the request header.
 *
 * The value must come from the header and not from the cookie: a browser
 * sends the cookie automatically on a cross site request, but it cannot send
 * a custom header without a CORS preflight. Reading the cookie here would
 * make the check pass for any cross site form post.
 */
export function readCsrfToken(req: Request): string | undefined {
  const header = req.headers["x-csrf-token"];
  if (typeof header === "string" && header.length > 0) return header;
  return undefined;
}
