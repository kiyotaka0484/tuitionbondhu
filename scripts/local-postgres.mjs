#!/usr/bin/env node
/**
 * Local PostgreSQL helper for TuitionBondhu.
 *
 * Production deployments run PostgreSQL as its own service (see
 * docker-compose.yml). For local development and for the automated test
 * suite this script manages a real PostgreSQL server that ships with the
 * `embedded-postgres` package, so no Docker daemon and no globally installed
 * PostgreSQL are required.
 *
 * Usage:
 *   node scripts/local-postgres.mjs start     # start (foreground, Ctrl+C stops)
 *   node scripts/local-postgres.mjs start --daemon
 *   node scripts/local-postgres.mjs stop
 *   node scripts/local-postgres.mjs status
 *   node scripts/local-postgres.mjs url
 *
 * The same helpers are exported for the Vitest global setup.
 */
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const PLATFORM_PACKAGES = {
  "win32-x64": "@embedded-postgres/windows-x64",
  "linux-x64": "@embedded-postgres/linux-x64",
  "linux-arm64": "@embedded-postgres/linux-arm64",
  "darwin-x64": "@embedded-postgres/darwin-x64",
  "darwin-arm64": "@embedded-postgres/darwin-arm64",
};

const DB_USER = process.env.LOCAL_PG_USER || "tuitionbondhu";
const DB_NAME = process.env.LOCAL_PG_DATABASE || "tuitionbondhu";
const DB_PORT = Number(process.env.LOCAL_PG_PORT || 55432);
const DATA_DIR = process.env.LOCAL_PG_DATA_DIR || path.join(ROOT, ".local", "postgres");
const LOG_FILE = path.join(ROOT, ".local", "postgres.log");

function platformKey() {
  return `${process.platform}-${process.arch}`;
}

export function resolveBinDir() {
  const pkg = PLATFORM_PACKAGES[platformKey()];
  if (!pkg) {
    throw new Error(
      `Unsupported platform ${platformKey()} for the embedded PostgreSQL helper. ` +
        `Start PostgreSQL yourself and set DATABASE_URL, or use Docker Compose.`,
    );
  }
  const entry = require.resolve(pkg);
  const base = path.resolve(path.dirname(entry), "..", "native", "bin");
  if (!fs.existsSync(path.join(base, process.platform === "win32" ? "pg_ctl.exe" : "pg_ctl"))) {
    throw new Error(
      `Embedded PostgreSQL binaries are missing at ${base}. ` +
        `Run "npm install" and approve the install scripts for ${pkg}.`,
    );
  }
  return base;
}

function bin(name) {
  const dir = resolveBinDir();
  return path.join(dir, process.platform === "win32" ? `${name}.exe` : name);
}

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { stdio: "pipe", encoding: "utf8", ...opts });
}

function isRunning() {
  try {
    const out = run(bin("pg_ctl"), ["-D", DATA_DIR, "status"]);
    return /server is running/i.test(out);
  } catch {
    return false;
  }
}

export function databaseUrl() {
  return `postgresql://${DB_USER}@127.0.0.1:${DB_PORT}/${DB_NAME}?schema=public`;
}

function initialiseCluster() {
  if (fs.existsSync(path.join(DATA_DIR, "PG_VERSION"))) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const args = ["-D", DATA_DIR, "-U", DB_USER, "--auth=trust", "-E", "UTF8", "--no-sync"];
  if (process.platform !== "win32") args.push("--locale=C");
  console.log("[postgres] initialising a new cluster in", DATA_DIR);
  run(bin("initdb"), args, { stdio: "inherit" });
}

async function ensureDatabase() {
  const { Client } = require("pg");
  const admin = new Client({
    host: "127.0.0.1",
    port: DB_PORT,
    user: DB_USER,
    database: "postgres",
  });
  await admin.connect();
  try {
    const { rows } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [DB_NAME]);
    if (rows.length === 0) {
      await admin.query(`CREATE DATABASE "${DB_NAME}"`);
      console.log(`[postgres] created database ${DB_NAME}`);
    }
  } finally {
    await admin.end();
  }
}

export async function start({ daemon = false } = {}) {
  initialiseCluster();
  if (!isRunning()) {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    console.log(`[postgres] starting on port ${DB_PORT}`);
    // PostgreSQL lowers its own connection limit when the shared memory of a
    // container is small. The limit is raised here so that the API, the test
    // suite and a second tool can be connected at the same time.
    run(bin("pg_ctl"), [
      "-D",
      DATA_DIR,
      "-l",
      LOG_FILE,
      "-o",
      `-p ${DB_PORT} -h 127.0.0.1 -c max_connections=100`,
      "-w",
      "start",
    ], {
      stdio: "inherit",
    });
  }
  await ensureDatabase();
  const url = databaseUrl();
  console.log(`[postgres] ready: ${url}`);
  writeEnvFile(url);

  if (!daemon) {
    const stop = async () => {
      await stopServer();
      process.exit(0);
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    console.log("[postgres] press Ctrl+C to stop");
    await new Promise(() => {});
  }
  return url;
}

export async function stopServer() {
  if (!fs.existsSync(path.join(DATA_DIR, "PG_VERSION"))) return false;
  if (!isRunning()) return false;
  console.log("[postgres] stopping");
  run(bin("pg_ctl"), ["-D", DATA_DIR, "-m", "fast", "-w", "stop"], { stdio: "inherit" });
  return true;
}

function writeEnvFile(url) {
  const target = path.join(ROOT, ".env.local");
  const body = [
    "# Generated by scripts/local-postgres.mjs - local development database only.",
    `DATABASE_URL="${url}"`,
    "",
  ].join("\n");
  fs.writeFileSync(target, body, "utf8");
}

function status() {
  const running = isRunning();
  console.log(`[postgres] data dir : ${DATA_DIR}`);
  console.log(`[postgres] running  : ${running ? "yes" : "no"}`);
  console.log(`[postgres] url      : ${databaseUrl()}`);
  return running;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const command = process.argv[2] || "status";
  const daemon = process.argv.includes("--daemon");
  try {
    if (command === "start") {
      if (daemon) {
        fs.mkdirSync(path.join(ROOT, ".local"), { recursive: true });
        const out = fs.openSync(path.join(ROOT, ".local", "postgres-daemon.log"), "a");
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url), "start"], {
          detached: true,
          stdio: ["ignore", out, out],
        });
        child.unref();
        console.log("[postgres] started in the background");
      } else {
        await start({ daemon: false });
      }
    } else if (command === "stop") {
      const stopped = await stopServer();
      console.log(stopped ? "[postgres] stopped" : "[postgres] was not running");
    } else if (command === "url") {
      console.log(databaseUrl());
    } else {
      status();
    }
  } catch (error) {
    console.error("[postgres] failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
