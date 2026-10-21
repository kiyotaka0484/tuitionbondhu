import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import { env } from "../config/env.js";

/**
 * Password hashing (Argon2id).
 *
 * The parameters are the OWASP recommended baseline for Argon2id. They are
 * stored inline in the hash string by @node-rs/argon2, so they can be raised
 * later without invalidating existing hashes.
 */
const ARGON_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export async function hashPassword(password: string): Promise<string> {
  return argonHash(password, ARGON_OPTIONS);
}

export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  if (!storedHash) return false;
  try {
    return await argonVerify(storedHash, password);
  } catch {
    return false;
  }
}

/** A dummy hash used to keep the timing of "unknown email" and "wrong password" similar. */
let dummyHashPromise: Promise<string> | null = null;
export async function dummyVerify(): Promise<void> {
  if (!dummyHashPromise) dummyHashPromise = hashPassword("dummy-password-for-timing-equalisation");
  await argonVerify(await dummyHashPromise, "not-the-password");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/**
 * Hashes a secret that must never be stored in plain text (session tokens,
 * one-time reset and verification tokens).
 */
export function hashSecret(secret: string): string {
  return createHmac("sha256", env.TOKEN_PEPPER).update(secret).digest("hex");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

/** Derives the CSRF token that belongs to a session token. */
export function deriveCsrfToken(sessionToken: string): string {
  return createHmac("sha256", env.TOKEN_PEPPER).update(`${sessionToken}:csrf`).digest("base64url");
}
