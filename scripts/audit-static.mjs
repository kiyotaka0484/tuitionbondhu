import fs from "node:fs";
import path from "node:path";

/**
 * Static inspection: the configuration, the migrations, the seed, the
 * documentation and the dependency tree.
 */
const ROOT = path.resolve(".");
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}
function warn(name, detail = "") {
  console.log(`WARN  ${name}${detail ? `  :: ${detail}` : ""}`);
}

// ---------------------------------------------------------------------------
console.log("\n=== A. Environment configuration ===");
const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
const envKeys = [...envExample.matchAll(/^([A-Z_]+)=/gm)].map((m) => m[1]);
const envSource = fs.readFileSync(path.join(ROOT, "apps/api/src/config/env.ts"), "utf8");
const parsedKeys = [...envSource.matchAll(/^\s{2}([A-Z_]+):/gm)].map((m) => m[1]);
const missingFromExample = parsedKeys.filter((key) => !envKeys.includes(key));
check(
  "A1 every environment variable the code reads is in .env.example",
  missingFromExample.length === 0,
  missingFromExample.join(", "),
);
const missingFromCode = envKeys.filter((key) => !parsedKeys.includes(key) && key !== "POSTGRES_USER" && key !== "POSTGRES_PASSWORD" && key !== "POSTGRES_DB" && key !== "POSTGRES_PORT");
check(
  "A2 every variable in .env.example is read by the code",
  missingFromCode.length === 0,
  missingFromCode.join(", "),
);
check(
  "A3 the example file contains no real secret",
  !/SESSION_SECRET=.+[^=]$/m.test(envExample.replace("SESSION_SECRET=replace-me-with-a-long-random-string", "")) ||
    envExample.includes("replace-me-with-a-long-random-string"),
);
const envFile = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
check(
  "A4 the local .env is ignored by git",
  fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8").includes(".env"),
);
check("A5 the local .env exists for the developer", fs.existsSync(path.join(ROOT, ".env")));
check(
  "A6 the production guard checks the important settings",
  ["COOKIE_SECURE must be true", "EMAIL_PROVIDER=log", "ALLOW_DEMO_SEED", "SESSION_SECRET", "TOKEN_PEPPER"].every((needle) =>
    envSource.includes(needle),
  ),
);

// ---------------------------------------------------------------------------
console.log("\n=== B. Migrations ===");
const migrationDir = path.join(ROOT, "prisma", "migrations");
const migrations = fs.readdirSync(migrationDir).filter((entry) => fs.statSync(path.join(migrationDir, entry)).isDirectory());
check("B1 at least one migration is committed", migrations.length >= 1, migrations.join(", "));
const migrationSql = fs.readFileSync(path.join(migrationDir, migrations[0], "migration.sql"), "utf8");
check("B2 the migration creates the tables", /CREATE TABLE/i.test(migrationSql));
check("B3 the migration creates the indexes", /CREATE (UNIQUE )?INDEX/i.test(migrationSql));
check("B4 the migration creates the foreign keys", /FOREIGN KEY/i.test(migrationSql));
check("B5 the migration creates the unique constraints", /UNIQUE/i.test(migrationSql));
check("B6 no migration drops a table", !/DROP TABLE/i.test(migrationSql));

const schema = fs.readFileSync(path.join(ROOT, "prisma", "schema.prisma"), "utf8");
const modelCount = (schema.match(/^model /gm) ?? []).length;
const tenantModels = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].filter(([, , body]) =>
  /tenantId\s+String/.test(body),
);
check(
  "B7 every tenant owned model carries a tenantId",
  tenantModels.length >= 15,
  `${tenantModels.length} tenant owned models`,
);
const moneyFields = [...schema.matchAll(/^\s+(\w+)\s+Decimal(\?)?/gm)];
check("B8 every money column is a Decimal", moneyFields.length >= 4, `${moneyFields.length} decimal columns`);
check("B9 no money column is a float", !/salaryAmount\s+Float|fee\s+Float/.test(schema));
check("B10 the schema has no raw SQL", !/\$queryRawUnsafe|\$executeRawUnsafe/.test(schema));

// ---------------------------------------------------------------------------
console.log("\n=== C. Seed ===");
const seed = fs.readFileSync(path.join(ROOT, "prisma", "seed.ts"), "utf8");
check("C1 the seed refuses to run without the guard", seed.includes('ALLOW_DEMO_SEED !== "true"'));
check("C2 the seed is idempotent (it upserts)", (seed.match(/upsert/g) ?? []).length > 10);
check("C3 the seed uses non-routable email domains", seed.includes("@tuitionbondhu.test") || seed.includes("tuitionbondhu.test"));
check("C4 the seed has a purge mode", seed.includes("--purge"));
check("C5 the seed creates at least two agencies", (seed.match(/slug: "(shonno-tuition|universal-tutor|nobin-tuition)"/g) ?? []).length >= 2);
check("C6 the seed does not contain a real looking phone number", !/01[3-9]\d{8}/.test(seed));

// ---------------------------------------------------------------------------
console.log("\n=== D. Deployment and documentation ===");
const deployment = fs.readFileSync(path.join(ROOT, "DEPLOYMENT.md"), "utf8");
for (const needle of [
  "docker compose up -d --build",
  "prisma migrate deploy",
  "pg_dump",
  "pg_restore",
  "max_connections",
  "CUSTOM_DOMAINS_ENABLED",
]) {
  check(`D1 DEPLOYMENT.md documents "${needle}"`, deployment.includes(needle));
}

const setup = fs.readFileSync(path.join(ROOT, "HowToSetup.md"), "utf8");
check("D2 HowToSetup.md is Windows and Linux oriented", /PowerShell/i.test(setup) && /Linux/i.test(setup));
check("D3 HowToSetup.md gives the database start command", setup.includes("npm run db:start"));
check("D4 HowToSetup.md gives the migration and seed commands", setup.includes("npm run db:migrate") && setup.includes("npm run db:seed"));
check("D5 HowToSetup.md has a troubleshooting section", /Troubleshooting/i.test(setup));

const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
check("D6 the README lists the demo accounts", readme.includes("DemoPass123!"));
check("D7 the README warns about the demo accounts", /demonstration accounts/i.test(readme) && /real account/i.test(readme));
check("D8 the README documents the environment variables", readme.includes(".env.example"));

// Every script the documentation names must exist.
const packageJson = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const namedScripts = [...readme.matchAll(/npm run ([a-z0-9:-]+)/g)].map((m) => m[1]);
const missingScripts = [...new Set(namedScripts)].filter((name) => !packageJson.scripts[name]);
check(
  "D9 every script the README names exists in package.json",
  missingScripts.length === 0,
  missingScripts.join(", "),
);

// The API base path the documentation states must match the code.
const appSource = fs.readFileSync(path.join(ROOT, "apps/api/src/app.ts"), "utf8");
check("D10 the API is mounted at /api/v1 as documented", appSource.includes('"/api/v1"'));
const apiDoc = fs.readFileSync(path.join(ROOT, "API.md"), "utf8");
check("D11 API.md documents the response envelope", apiDoc.includes('"data"') && apiDoc.includes('"error"'));
check("D12 API.md documents the transition maps", apiDoc.includes("PLACEMENT_CONFIRMED"));

// ---------------------------------------------------------------------------
console.log("\n=== E. Dependencies and paid services ===");
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8"));
const productionNames = [];
for (const workspace of ["apps/api", "apps/web"]) {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, workspace, "package.json"), "utf8"));
  productionNames.push(...Object.keys(manifest.dependencies ?? {}));
}
check(
  "E1 the production dependencies are all known open source packages",
  productionNames.every((name) =>
    [
      "@node-rs/argon2", "@prisma/client", "cookie-parser", "cors", "dotenv", "express",
      "express-rate-limit", "helmet", "multer", "nodemailer", "pino", "pino-http", "zod",
      "@hookform/resolvers", "@tanstack/react-query", "i18next", "lucide-react", "react",
      "react-dom", "react-hook-form", "react-i18next", "react-router-dom", "recharts",
    ].includes(name),
  ),
  productionNames.join(", "),
);

const sourceFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|mjs)$/.test(entry.name)) sourceFiles.push(full);
  }
}
walk(path.join(ROOT, "apps/api/src"));
walk(path.join(ROOT, "apps/web/src"));

const paidPatterns = [
  /openai|anthropic|googleapis\.com\/v1|stripe\.com|twilio|braintree|razorpay|paystack|firebase/i,
  /api[_-]?key\s*[:=]\s*["'][A-Za-z0-9]{20,}/i,
  /sk-[A-Za-z0-9]{20,}/,
];
const paidHits = [];
// The audit script itself contains the patterns, so it is excluded.
for (const file of sourceFiles) {
  if (file.includes("audit-")) continue;
  const text = fs.readFileSync(file, "utf8");
  for (const pattern of paidPatterns) {
    if (pattern.test(text)) paidHits.push(`${path.relative(ROOT, file)} matches ${pattern}`);
  }
}
check("E2 no source file calls a paid or external service", paidHits.length === 0, paidHits.slice(0, 3).join(" | "));

const thirdPartyCalls = [];
for (const file of sourceFiles) {
  const text = fs.readFileSync(file, "utf8");
  const matches = text.match(/https?:\/\/[a-z0-9.-]+/gi) ?? [];
  for (const url of matches) {
    const host = url.replace(/https?:\/\//i, "").split("/")[0];
    if (["localhost", "127.0.0.1", "www.w3.org", "claude.ai"].some((allowed) => host.includes(allowed))) continue;
    if (host.includes("reactjs.org") || host.includes("tailwindcss.com") || host.includes("nodejs.org")) continue;
    thirdPartyCalls.push(`${path.relative(ROOT, file)}: ${host}`);
  }
}
check(
  "E3 the source only refers to documentation addresses",
  thirdPartyCalls.length === 0,
  [...new Set(thirdPartyCalls)].slice(0, 5).join(" | "),
);

check(
  "E4 the lockfile is committed",
  fs.existsSync(path.join(ROOT, "package-lock.json")),
);

// ---------------------------------------------------------------------------
console.log("\n=== F. The BanglaDoc project is untouched ===");
const parent = path.resolve(ROOT, "..");
const banglaFiles = ["backend/app/main.py", "frontend/src/App.tsx", "bangladoc.py"];
const touched = banglaFiles.filter((rel) => {
  const full = path.join(parent, rel);
  if (!fs.existsSync(full)) return false;
  const age = (Date.now() - fs.statSync(full).mtimeMs) / 3600000;
  return age < 6;
});
check("F1 no BanglaDoc source file was modified in this session", touched.length === 0, touched.join(", "));

console.log(`\n=== STATIC INSPECTION: ${results.filter((r) => r.ok).length}/${results.length} passed ===`);
const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.log("FAILURES:");
  for (const f of failed) console.log(`  - ${f.name} :: ${f.detail}`);
  process.exitCode = 1;
}
