import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import { isProduction } from "../config/env.js";

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, "NOT_FOUND", `No route matches ${req.method} ${req.originalUrl}.`));
}

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(422).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "The request did not pass validation.",
        details: { issues: error.issues },
      },
    });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      res.status(409).json({
        error: { code: "CONFLICT", message: "A record with these details already exists." },
      });
      return;
    }
    if (error.code === "P2025") {
      res.status(404).json({ error: { code: "NOT_FOUND", message: "The requested record was not found." } });
      return;
    }
    if (error.code === "P2003") {
      res.status(409).json({
        error: { code: "CONFLICT", message: "The record is still referenced by other records." },
      });
      return;
    }
  }

  // A body that the parser could not read is the caller's mistake, not a
  // server fault. Without this the parser errors would be reported as a 500.
  if (isBodyParserError(error)) {
    const status = error.status ?? error.statusCode ?? 400;
    res.status(status).json({
      error: {
        code: status === 413 ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
        message:
          status === 413
            ? "The request body is larger than the server accepts."
            : "The request body could not be read as JSON.",
      },
    });
    return;
  }

  logger.error({ err: error, path: req.originalUrl, method: req.method }, "unhandled error");

  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong on our side.",
      ...(isProduction ? {} : { debug: error instanceof Error ? error.message : String(error) }),
    },
  });
}

/**
 * Recognises the errors that body-parser raises for a malformed or oversized
 * body. They carry a `type` and a status.
 */
function isBodyParserError(
  error: unknown,
): error is { type?: string; status?: number; statusCode?: number } {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { type?: string; status?: number; statusCode?: number };
  return (
    typeof candidate.type === "string" &&
    (candidate.type === "entity.parse.failed" || candidate.type === "entity.too.large")
  );
}
