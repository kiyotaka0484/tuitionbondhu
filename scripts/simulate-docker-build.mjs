/**
 * Simulates the Docker "build" stage on this host, because no container
 * runtime is available here. The command sequence is the one in the
 * Dockerfile, and the build context is the whole project without
 * node_modules, the local database or the previous build output, which is
 * what "COPY . ." means.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve(".");
const STAGE = path.join(
  process.env.TEMP ?? "C:/Users/MD4966~1.NAZ/AppData/Local/Temp",
  "tb-dockerbuild",
);

const SKIP = new Set(["node_modules", ".local", "dist", "storage", "test-results", "playwright-report", ".git", ".env", ".env.local"]);

function copyTree(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(source, target);
    else if (entry.isFile()) fs.copyFileSync(source, target);
  }
}

function run(command, args, label) {
  console.log(`\n=== ${label} ===`);
  const started = Date.now();
  try {
    const output = execFileSync(command, args, {
      cwd: STAGE,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, npm_config_yes: "true" },
      shell: process.platform === "win32",
    });
    console.log(output.trim().split("\n").slice(-4).join("\n"));
    console.log(`    (${Math.round((Date.now() - started) / 1000)}s)`);
    return true;
  } catch (error) {
    const output = `${error.stdout ?? ""}${error.stderr ?? ""}`;
    console.log(output.trim().split("\n").slice(-14).join("\n"));
    return false;
  }
}

console.log("=== preparing a clean build context (the equivalent of COPY . .) ===");
fs.rmSync(STAGE, { recursive: true, force: true });
copyTree(SRC, STAGE);
let files = 0;
(function count(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) count(path.join(dir, entry.name));
    else files += 1;
  }
})(STAGE);
console.log(`context files: ${files}`);

const ok1 = run("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], "step 1: npm ci --ignore-scripts");
const ok2 = run("npx", ["prisma", "generate", "--schema", "prisma/schema.prisma"], "step 2: npx prisma generate");
const ok3 = run("npm", ["run", "build", "-w", "@tuitionbondhu/api"], "step 3a: build the API");
const ok4 = run("npm", ["run", "build", "-w", "@tuitionbondhu/web"], "step 3b: build the web application");

console.log("\n=== build stage outputs ===");
const checks = [
  ["apps/api/dist/server.js", fs.existsSync(path.join(STAGE, "apps/api/dist/server.js"))],
  ["apps/web/dist/index.html", fs.existsSync(path.join(STAGE, "apps/web/dist/index.html"))],
  ["prisma client generated", fs.existsSync(path.join(STAGE, "node_modules/.prisma/client"))],
  ["prisma migrations copied", fs.existsSync(path.join(STAGE, "prisma/migrations"))],
  ["package-lock.json copied", fs.existsSync(path.join(STAGE, "package-lock.json"))],
];
let allOk = true;
for (const [label, ok] of checks) {
  console.log(`${ok ? "OK  " : "MISS"}  ${label}`);
  if (!ok) allOk = false;
}
const assets = fs.existsSync(path.join(STAGE, "apps/web/dist/assets"))
  ? fs.readdirSync(path.join(STAGE, "apps/web/dist/assets")).length
  : 0;
console.log(`web assets: ${assets} files`);

console.log(`\nBUILD STAGE SIMULATION: ${ok1 && ok2 && ok3 && ok4 && allOk ? "SUCCESS" : "FAILED"}`);
process.exitCode = ok1 && ok2 && ok3 && ok4 && allOk ? 0 : 1;
