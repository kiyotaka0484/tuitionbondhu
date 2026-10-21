import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

// The global setup points DATABASE_URL at the test database before the
// workers start, so the environment is only loaded here as a fallback.
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.join(ROOT, ".env") });
}

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.EMAIL_PROVIDER = "log";
process.env.SESSION_SECRET = process.env.SESSION_SECRET ?? "test-session-secret-value-that-is-long-enough";
process.env.TOKEN_PEPPER = process.env.TOKEN_PEPPER ?? "test-token-pepper-value";
process.env.COOKIE_SECURE = "false";
process.env.ALLOW_DEMO_SEED = "false";
