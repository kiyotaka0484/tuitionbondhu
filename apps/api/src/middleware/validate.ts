import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { validationError } from "../lib/errors.js";

type Source = "body" | "query" | "params";

type Validator = {
  body?: z.ZodTypeAny;
  query?: z.ZodTypeAny;
  params?: z.ZodTypeAny;
};

/**
 * Validates and *replaces* the request parts with the parsed result, so
 * handlers always work with coerced, trusted values.
 */
export function validate(schemas: Validator) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params) as Request["params"];
      if (schemas.query) {
        const parsed = schemas.query.parse(req.query);
        Object.defineProperty(req, "query", { value: parsed, writable: true, configurable: true });
      }
      if (schemas.body) req.body = schemas.body.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        next(
          validationError("The request did not pass validation.", {
            issues: error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
              code: issue.code,
            })),
          }),
        );
        return;
      }
      next(error);
    }
  };
}

export function parseOrThrow<T extends z.ZodTypeAny>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw validationError("The request did not pass validation.", {
      issues: result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
        code: issue.code,
      })),
    });
  }
  return result.data;
}

export const idParam = z.object({ id: z.string().min(1) });
