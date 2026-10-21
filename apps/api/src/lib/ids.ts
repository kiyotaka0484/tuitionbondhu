import { randomBytes } from "node:crypto";

const ALPHABET = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function randomCode(length: number): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/** Human readable reference code, e.g. "TB-CIR-7K3M9Q". */
export function referenceCode(prefix: string): string {
  return `${prefix}-${randomCode(6)}`;
}

/** Deterministic, non-guessable identifier for public links. */
export function publicId(bytes = 12): string {
  return randomBytes(bytes).toString("base64url");
}
