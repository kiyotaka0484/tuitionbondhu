import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

dotenv.config({ path: path.join(ROOT, ".env") });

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
    stdio: "inherit",
  });

  execFileSync(process.execPath, [path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), path.join(ROOT, "prisma", "seed.ts")], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, ALLOW_DEMO_SEED: "true" },
  });
}
