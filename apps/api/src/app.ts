import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { pinoHttp } from "pino-http";

import { env, isProduction } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { ok } from "./lib/response.js";
import { attachAuth, loadTenantMembership } from "./middleware/auth.js";
import { csrfProtection } from "./middleware/csrf.js";
import { resolveTenant } from "./middleware/tenant.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { generalLimiter } from "./middleware/rateLimit.js";
import { asyncHandler, compose, createRouter } from "./lib/router.js";
import { prisma } from "./lib/prisma.js";

import authRoutes from "./modules/auth/routes.js";
import tutorRoutes from "./modules/tutors/routes.js";
import guardianRoutes from "./modules/guardians/routes.js";
import circularRoutes from "./modules/circulars/routes.js";
import applicationRoutes from "./modules/applications/routes.js";
import placementRoutes from "./modules/placements/routes.js";
import tenantRoutes, { acceptInvitationRouter } from "./modules/tenants/routes.js";
import notificationRoutes from "./modules/notifications/routes.js";
import moderationRoutes, { agencyModerationRouter } from "./modules/moderation/routes.js";
import platformRoutes from "./modules/platform/routes.js";
import publicRoutes from "./modules/public/routes.js";
import analyticsRoutes from "./modules/analytics/routes.js";
import referenceRoutes from "./modules/references/routes.js";
import directoryRoutes from "./modules/directory/routes.js";
import { runMatchingForCircular } from "./modules/matching/service.js";
import { PERMISSIONS } from "./modules/auth/permissions.js";
import { requirePermission } from "./middleware/auth.js";
import { validate } from "./middleware/validate.js";
import { z } from "zod";
import { requireAuth, requireTenantAccess } from "./middleware/auth.js";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  if (env.TRUST_PROXY) app.set("trust proxy", 1);

  // The content security policy includes "upgrade-insecure-requests" only
  // when the deployment is served over HTTPS. Sending it on a plain HTTP
  // deployment makes the browser rewrite the application scripts to HTTPS,
  // the application never loads, and the operator sees a blank page with no
  // error. APP_URL is the public address of the installation, so it is the
  // right signal.
  const servedOverHttps = env.APP_URL.startsWith("https://");

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          fontSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          // Helmet merges its own defaults into this object, so the
          // directive has to be set to null to remove it.
          upgradeInsecureRequests: servedOverHttps ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    }),
  );

  // CORS is a browser side policy, not an authorisation mechanism. A request
  // from an origin that is not allowed is answered without the CORS headers,
  // so the browser blocks the response. Throwing an error instead would turn
  // every such request into a server error, and it would break the module
  // scripts the web application loads, because a browser sends an Origin
  // header even for a same-origin module script.
  app.use(
    cors((req, callback) => {
      const requestOrigin = req.get("origin");
      const host = req.get("host");

      // A request without an Origin header is not a browser cross-origin
      // request. It is allowed.
      if (!requestOrigin) {
        callback(null, { credentials: true, origin: true });
        return;
      }

      // A same-origin request carries its own origin. Allowing it means a
      // mis-configured CORS_ORIGINS cannot break the installation.
      const isSameOrigin =
        Boolean(host) &&
        (requestOrigin === `http://${host}` || requestOrigin === `https://${host}`);

      const allowed = isSameOrigin || env.CORS_ORIGINS.includes(requestOrigin);
      callback(null, { credentials: true, origin: allowed });
    }),
  );

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));
  app.use(cookieParser());
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === "/api/v1/health" },
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
      },
    }),
  );

  app.use(generalLimiter);

  app.get(
    "/api/v1/health",
    asyncHandler(async (_req, res) => {
      let database = "ok";
      try {
        await prisma.$queryRaw`SELECT 1`;
      } catch {
        database = "error";
      }
      ok(res, {
        status: database === "ok" ? "healthy" : "degraded",
        database,
        service: "tuitionbondhu-api",
        version: "1.0.0",
        time: new Date().toISOString(),
      });
    }),
  );

  // The authentication chain must run in order: the session is resolved
  // first, the CSRF token is checked against that session, and the tenant
  // membership is loaded last.
  app.use(compose(attachAuth, csrfProtection, resolveTenant, loadTenantMembership));

  const v1 = createRouter();
  v1.use("/auth", authRoutes);
  v1.use("/tutor", tutorRoutes);
  v1.use("/guardian", guardianRoutes);
  v1.use("/agency/circulars", circularRoutes);
  v1.use("/agency/applications", applicationRoutes);
  v1.use("/agency/placements", placementRoutes);
  v1.use("/agency", tenantRoutes);
  v1.use("/agency", directoryRoutes);
  v1.use("/agency/moderation", agencyModerationRouter);
  v1.use("/agency/analytics", analyticsRoutes);
  v1.use("/notifications", notificationRoutes);
  v1.use("/reports", moderationRoutes);
  v1.use("/platform", platformRoutes);
  v1.use("/public", publicRoutes);
  v1.use("/reference", referenceRoutes);
  v1.use(acceptInvitationRouter);

  v1.get(
    "/agency/matches/:circularId",
    requireAuth,
    requireTenantAccess,
    requirePermission(PERMISSIONS.matchRun),
    validate({ params: z.object({ circularId: z.string().min(1) }) }),
    async (req, res) => {
      const { circularId } = req.params as { circularId: string };
      const matches = await runMatchingForCircular(req.tenant!.id, circularId);
      ok(res, { matches });
    },
  );

  app.use("/api/v1", v1);

  if (isProduction) {
  const currentFile = fileURLToPath(import.meta.url);
  const apiDist = path.dirname(currentFile);
  const webDist = path.resolve(apiDist, "../../../web/dist");

  if (fs.existsSync(path.join(webDist, "index.html"))) {
    app.use(express.static(webDist, { maxAge: "1h", index: false }));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(webDist, "index.html"));
    });
  } else {
    logger.error({ webDist }, "built frontend directory not found");
  }
}

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
