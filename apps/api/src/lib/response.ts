import type { Response } from "express";

/**
 * Consistent response envelopes.
 *
 * Success: { "data": ... , "meta"?: ... }
 * Failure: { "error": { "code", "message", "details"? } }
 */
export function ok(res: Response, data: unknown, meta?: unknown): Response {
  if (meta === undefined) {
    res.json({ data });
    return res;
  }
  res.json({ data, meta });
  return res;
}

export function created(res: Response, data: unknown): Response {
  res.status(201).json({ data });
  return res;
}

export function noContent(res: Response): Response {
  res.status(204).send();
  return res;
}
