import { Router, type Request, type Response, type NextFunction } from "express";

/**
 * Async aware router.
 *
 * Express 4 does not catch a rejected promise from an async route handler,
 * which leaves the request hanging forever. `createRouter` wraps every route
 * handler so a rejected promise is forwarded to the Express error handler.
 */
type AnyHandler = (req: Request, res: Response, next: NextFunction) => unknown;

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options", "all"] as const;

function wrap(handler: AnyHandler): AnyHandler {
  return (req, res, next) => {
    try {
      const result = handler(req, res, next);
      if (result && typeof (result as Promise<unknown>).catch === "function") {
        (result as Promise<unknown>).catch(next);
      }
    } catch (error) {
      next(error);
    }
  };
}

export function createRouter(): ReturnType<typeof Router> {
  const router = Router();
  const target = router as unknown as Record<string, (...args: unknown[]) => unknown>;

  for (const method of METHODS) {
    const original = target[method].bind(router) as (...args: unknown[]) => unknown;
    target[method] = (...args: unknown[]) => {
      const wrapped = args.map((arg, index) =>
        index === 0 || typeof arg !== "function" ? arg : wrap(arg as AnyHandler),
      );
      return original(...wrapped);
    };
  }

  return router;
}

/**
 * Wraps a standalone async middleware so a rejection reaches the error
 * handler instead of hanging the request.
 */
export function asyncHandler(handler: AnyHandler): AnyHandler {
  return wrap(handler);
}

type Middleware = (req: Request, res: Response, next: NextFunction) => unknown;

/**
 * Composes middleware into a single handler that runs them strictly in
 * order.
 *
 * Express 4 does not await an async middleware, so several async
 * middlewares chained with `app.use` can run out of order. That matters for
 * the authentication chain: the CSRF check must run *after* the session has
 * been resolved, otherwise it would silently do nothing.
 */
export function compose(...middlewares: Middleware[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    let index = 0;
    const run = (error?: unknown): void => {
      if (error) {
        next(error);
        return;
      }
      const middleware = middlewares[index];
      index += 1;
      if (!middleware) {
        next();
        return;
      }
      try {
        const result = middleware(req, res, run);
        if (result && typeof (result as Promise<unknown>).catch === "function") {
          (result as Promise<unknown>).catch(run);
        }
      } catch (thrown) {
        run(thrown);
      }
    };
    run();
  };
}
