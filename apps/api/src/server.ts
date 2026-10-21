import fs from "node:fs";
import { createApp } from "./app.js";
import { env, storageRoot } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();

// The upload directory has to exist before the first request arrives.
try {
  fs.mkdirSync(storageRoot, { recursive: true });
} catch (error) {
  logger.error({ err: error, storageRoot }, "could not create the storage directory");
}

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, "TuitionBondhu API is listening");
  logger.info(
    {
      cookieSecure: env.COOKIE_SECURE,
      advice: env.COOKIE_SECURE
        ? "The session cookie is marked Secure, so a browser only stores it for an HTTPS origin (localhost counts). Put the application behind a TLS terminating proxy, and use COOKIE_SECURE=false only for a local evaluation."
        : "The session cookie is not marked Secure. Use this only for a local evaluation over plain HTTP.",
    },
    "session cookie policy",
  );
});

async function shutdown(signal: string) {
  logger.info({ signal }, "shutting down");
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  logger.error({ err: reason }, "unhandled rejection");
});
