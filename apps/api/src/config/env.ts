import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

/**
 * The repository root is four levels above this file
 * (apps/api/src/config -> apps/api/src -> apps/api -> apps -> root).
 * The environment file always lives there so the same file works whether the
 * server is started from the repository root or from a workspace folder.
 */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

dotenv.config({ path: path.join(REPO_ROOT, ".env") });
if (process.env.NODE_ENV !== "test") {
  // The local database helper writes .env.local, which overrides .env for
  // development. The test suite must keep the test database, so this is
  // skipped when NODE_ENV=test.
  dotenv.config({ path: path.join(REPO_ROOT, ".env.local"), override: true });
}

const booleanish = z
  .union([z.boolean(), z.string()])
  .transform((value) =>
    typeof value === "boolean" ? value : ["true", "1", "yes", "on"].includes(value.toLowerCase()),
  );

const csv = z
  .union([z.string(), z.array(z.string())])
  .transform((value) => (Array.isArray(value) ? value : value.split(",").map((item) => item.trim())))
  .transform((items) => items.filter(Boolean));

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_URL: z.string().url().default("http://localhost:4000"),
  WEB_URL: z.string().url().default("http://localhost:5173"),
  CORS_ORIGINS: csv.default(["http://localhost:5173", "http://127.0.0.1:5173"]),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  TOKEN_PEPPER: z.string().min(16, "TOKEN_PEPPER must be at least 16 characters"),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 90).default(168),
  COOKIE_SECURE: booleanish.default(false),
  COOKIE_DOMAIN: z.string().optional().default(""),
  TRUST_PROXY: booleanish.default(false),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  EMAIL_PROVIDER: z.enum(["log", "smtp"]).default("log"),
  EMAIL_FROM: z.string().default("no-reply@tuitionbondhu.local"),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: booleanish.default(false),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASSWORD: z.string().optional().default(""),
  STORAGE_DIR: z.string().default("storage"),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(50).default(4),
  CUSTOM_DOMAINS_ENABLED: booleanish.default(false),
  PUBLIC_BASE_DOMAIN: z.string().default("localhost:4000"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  ALLOW_DEMO_SEED: booleanish.default(false),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`).join("\n");
  console.error(`\nTuitionBondhu could not start because the environment is incomplete:\n${issues}\n`);
  console.error("Copy .env.example to .env and fill in the missing values.\n");
  process.exit(1);
}

export const env = parsed.data;

export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";

const EXAMPLE_SECRETS = ["replace-me-with-a-long-random-string", "replace-me-with-a-second-long-random-string"];

if (isProduction) {
  const problems: string[] = [];
  if (EXAMPLE_SECRETS.includes(env.SESSION_SECRET) || env.SESSION_SECRET.startsWith("local-")) {
    problems.push("SESSION_SECRET still uses the example value.");
  }
  if (EXAMPLE_SECRETS.includes(env.TOKEN_PEPPER) || env.TOKEN_PEPPER.startsWith("local-")) {
    problems.push("TOKEN_PEPPER still uses the example value.");
  }
  if (!env.COOKIE_SECURE) problems.push("COOKIE_SECURE must be true in production.");
  if (env.EMAIL_PROVIDER === "log") {
    problems.push("EMAIL_PROVIDER=log would print verification links to the log. Configure an SMTP provider.");
  }
  if (env.ALLOW_DEMO_SEED) problems.push("ALLOW_DEMO_SEED must be false in production.");
  if (problems.length > 0) {
    console.error("\nRefusing to start in production with an unsafe configuration:\n");
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error("\n");
    process.exit(1);
  }
}

export const storageRoot = path.isAbsolute(env.STORAGE_DIR)
  ? env.STORAGE_DIR
  : path.resolve(REPO_ROOT, env.STORAGE_DIR);

export const COOKIE_NAMES = {
  session: "tb_session",
  csrf: "tb_csrf",
} as const;
