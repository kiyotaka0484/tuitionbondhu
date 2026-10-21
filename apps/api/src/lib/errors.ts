/**
 * Application level errors.
 *
 * Every error that reaches the client goes through `AppError` so the API
 * never leaks stack traces, SQL fragments or internal messages.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;
  readonly expose: boolean;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.expose = true;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, "BAD_REQUEST", message, details);

export const validationError = (message: string, details?: unknown) =>
  new AppError(422, "VALIDATION_ERROR", message, details);

export const unauthorized = (message = "Authentication is required.") =>
  new AppError(401, "UNAUTHENTICATED", message);

export const forbidden = (message = "You do not have permission to perform this action.") =>
  new AppError(403, "FORBIDDEN", message);

export const notFound = (message = "The requested record was not found.") =>
  new AppError(404, "NOT_FOUND", message);

export const conflict = (message: string, details?: unknown) =>
  new AppError(409, "CONFLICT", message, details);

export const tooManyRequests = (message = "Too many requests. Please slow down and try again.") =>
  new AppError(429, "RATE_LIMITED", message);

export const internal = (message = "Something went wrong.") => new AppError(500, "INTERNAL_ERROR", message);
