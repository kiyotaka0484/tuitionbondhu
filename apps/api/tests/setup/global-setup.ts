import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

dotenv.config({ path: path.join(ROOT, ".env") });

const TEST_DATABASE = process.env.TEST_DATABASE_NAME ?? "tuitionbondhu_test";

/**
 * Test database bootstrap.
 *
 * The suite runs against a real PostgreSQL server - the same engine the
 * product uses in production. The server that ships with `embedded-postgres`
 * is started automatically when nothing is listening yet, so a buyer only
 * needs Node.js to run the tests.
 */
export async function setup(): Promise<void> {
  const baseUrl = process.env.DATABASE_URL;
  if (!baseUrl) throw new Error("DATABASE_URL is not configured. Copy .env.example to .env.");

  const url = new URL(baseUrl);
  const adminUrl = new URL(baseUrl);
  adminUrl.pathname = "/postgres";

  await ensureServerRunning(url.port || "5432", url.hostname);

  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const { rows } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [TEST_DATABASE]);
    if (rows.length === 0) {
      await admin.query(`CREATE DATABASE "${TEST_DATABASE}"`);
    }
  } finally {
    await admin.end();
  }

  const testUrl = new URL(baseUrl);
  testUrl.pathname = `/${TEST_DATABASE}`;
  process.env.DATABASE_URL = testUrl.toString();
  process.env.NODE_ENV = "test";

  const prismaCli = path.join(ROOT, "node_modules", "prisma", "build", "index.js");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: testUrl.toString() },
    stdio: "inherit",
  });
}

async function ensureServerRunning(port: string, host: string): Promise<void> {
  const client = new pg.Client({ host, port: Number(port), user: "tuitionbondhu", database: "postgres" });
  try {
    await client.connect();
    await client.end();
    return;
  } catch {
    // The server is not running yet, so start the bundled one.
  }

  execFileSync("node", [path.join(ROOT, "scripts", "local-postgres.mjs"), "start", "--daemon"], {
    cwd: ROOT,
    stdio: "inherit",
  });

  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      const probe = new pg.Client({ host, port: Number(port), user: "tuitionbondhu", database: "postgres" });
      await probe.connect();
      await probe.end();
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error("The local PostgreSQL server did not start in time.");
}

export async function teardown(): Promise<void> {
  // The server is left running so the developer can inspect the test data.
}
