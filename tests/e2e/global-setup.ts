import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

dotenv.config({ path: path.join(ROOT, ".env") });

const TEST_DATABASE_URL = process.env.E2E_DATABASE_URL ?? isolatedDatabaseUrl(process.env.DATABASE_URL);
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.NODE_ENV = "test";

/**
 * Prepares the database for the end to end run.
 *
 * The migrations are applied and the demonstration dataset is loaded, so the
 * tests run against realistic records instead of an empty database.
 */
export default async function globalSetup(): Promise<void> {
  const prismaCli = path.join(ROOT, "node_modules", "prisma", "build", "index.js");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL, NODE_ENV: "test" },
    stdio: "inherit",
  });

  execFileSync(process.execPath, [path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), path.join(ROOT, "prisma", "seed.ts")], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, ALLOW_DEMO_SEED: "true" },
  });
}

function isolatedDatabaseUrl(configuredUrl: string | undefined): string {
  const url = new URL(configuredUrl ?? "postgresql://tuitionbondhu@127.0.0.1:55432/tuitionbondhu_test?schema=public");
  url.pathname = "/tuitionbondhu_test";
  return url.toString();
}
