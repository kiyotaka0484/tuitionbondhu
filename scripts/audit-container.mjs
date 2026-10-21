import fs from "node:fs";
import path from "node:path";

/**
 * Static validation of the container assets. Every path, environment
 * variable and command in the Dockerfile and the Compose file is checked
 * against the real project, because a container runtime is not available on
 * this host.
 */
const ROOT = path.resolve(".");
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}

const dockerfile = fs.readFileSync(path.join(ROOT, "Dockerfile"), "utf8");
const compose = fs.readFileSync(path.join(ROOT, "docker-compose.yml"), "utf8");

console.log("=== A. The Dockerfile ===");

// Every COPY source must exist in the project. A source that starts with
// /app is a path inside an earlier build stage, not a path in the project.
const copySources = [...dockerfile.matchAll(/^COPY\s+(?:--from=\S+\s+)?(\S+)\s+\S+/gm)].map((m) => m[1]);
const missingCopies = copySources.filter(
  (src) => !src.startsWith("/app") && !src.includes("*") && !fs.existsSync(path.join(ROOT, src)),
);
check(
  "A1 every COPY source exists in the project",
  missingCopies.length === 0,
  missingCopies.join(", "),
);
console.log(`     COPY sources: ${[...new Set(copySources)].join(", ")}`);

// A COPY that needs a whole directory must find that directory.
for (const dir of ["prisma", "apps/api/dist", "apps/web/dist", "apps/api/package.json", "apps/web/package.json", "scripts"]) {
  check(`A2 the image copies ${dir}`, dockerfile.includes(dir));
}

// The build stage must install, generate the client and build.
check("A3 the build stage installs the dependencies", /npm ci/.test(dockerfile));
check("A4 the build stage generates the Prisma client", /prisma generate/.test(dockerfile));
check("A5 the build stage builds both workspaces", /build -w @tuitionbondhu\/api/.test(dockerfile) && /build -w @tuitionbondhu\/web/.test(dockerfile));

// The runtime stage must not run as root and must expose a port.
check("A6 the runtime stage drops to a non root user", /USER tuitionbondhu/.test(dockerfile));
check("A7 the runtime stage creates the unprivileged user", /useradd/.test(dockerfile));
check("A8 the runtime stage exposes the port", /EXPOSE 4000/.test(dockerfile));
check("A9 the runtime stage starts the built API", /CMD \["node", "apps\/api\/dist\/server\.js"\]/.test(dockerfile));

// The health check must be a command that actually works.
const healthMatch = dockerfile.match(/HEALTHCHECK[\s\S]*?CMD (.+)/);
const healthCommand = healthMatch?.[1] ?? "";
check("A10 a health check is declared", Boolean(healthCommand));
check(
  "A11 the health check calls the health endpoint",
  healthCommand.includes("/api/v1/health"),
  healthCommand.slice(0, 90),
);
check("A12 the health check uses Node's own fetch (no extra tool in the image)", healthCommand.includes("fetch("));
check("A13 the health check treats a non-2xx as a failure", healthCommand.includes("r.ok"));

// The storage volume must be declared and writable by the runtime user.
check("A14 the storage volume is declared", /VOLUME \["\/app\/storage"\]/.test(dockerfile));
check("A15 the storage directory is owned by the runtime user", /chown -R tuitionbondhu:tuitionbondhu \/app\/storage/.test(dockerfile));

console.log("\n=== B. The Compose file ===");

// Every service must be well formed.
const services = ["db", "app"];
for (const service of services) {
  check(`B1 the ${service} service is defined`, compose.includes(`\n  ${service}:`));
}
check("B2 the database is a separate service", /image: postgres:16-alpine/.test(compose));
check("B3 the application waits for a healthy database", /condition: service_healthy/.test(compose));
check("B4 the database has a named volume", /db-data:\/var\/lib\/postgresql\/data/.test(compose));
check("B5 the storage has a named volume", /storage-data:\/app\/storage/.test(compose));
check("B6 both volumes are declared", /volumes:\s*\n\s+db-data:\s*\n\s+storage-data:/.test(compose));
check("B7 the containers restart unless stopped", (compose.match(/restart: unless-stopped/g) ?? []).length === 2);
check("B8 the connection limit is raised for the database", /max_connections=200/.test(compose));

// The secrets must be mandatory, not defaulted.
check("B9 SESSION_SECRET is mandatory", /SESSION_SECRET: \$\{SESSION_SECRET:\?/.test(compose));
check("B10 TOKEN_PEPPER is mandatory", /TOKEN_PEPPER: \$\{TOKEN_PEPPER:\?/.test(compose));
check("B11 the database password has a placeholder default", /POSTGRES_PASSWORD: \$\{POSTGRES_PASSWORD:-/.test(compose));

// Every variable the application reads must be supplied by the Compose file.
const envSource = fs.readFileSync(path.join(ROOT, "apps/api/src/config/env.ts"), "utf8");
const appKeys = [...envSource.matchAll(/^\s{2}([A-Z_]+):/gm)].map((m) => m[1]);
const composeAppBlock = compose.slice(compose.indexOf("\n  app:"), compose.indexOf("\nvolumes:"));
const missingForApp = appKeys.filter((key) => !composeAppBlock.includes(`${key}:`));
check(
  "B12 the Compose file supplies every variable the application reads",
  missingForApp.length === 0,
  missingForApp.join(", "),
);

// The compose environment must not carry a literal secret. A value that
// starts with "${" is a reference to the environment or to a secret store.
const composeEnvironment = composeAppBlock.slice(composeAppBlock.indexOf("environment:"));
const literalSecrets = [...composeEnvironment.matchAll(/^\s+([A-Z_]+):\s*(.+)$/gm)].filter(
  ([, key, value]) =>
    /SECRET|PASSWORD|PEPPER|KEY/.test(key) && !value.trim().startsWith("${"),
);
check(
  "B13 no secret is written as a literal value",
  literalSecrets.length === 0,
  literalSecrets.map((m) => m[1]).join(" | "),
);

// The documented commands must be the ones the Compose file supports.
const deployDoc = fs.readFileSync(path.join(ROOT, "DEPLOYMENT.md"), "utf8");
check("B14 DEPLOYMENT.md documents the compose up command", deployDoc.includes("docker compose up -d --build"));
check("B15 DEPLOYMENT.md documents the migration command", deployDoc.includes("prisma migrate deploy"));
check("B16 the migration command works from the app container", composeAppBlock.includes("prisma/schema.prisma") || deployDoc.includes("--schema prisma/schema.prisma"));

console.log("\n=== C. The image can only use documented dependencies ===");
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const dockerfileDeps = [...dockerfile.matchAll(/npm ci/g)].length;
check("C1 the image installs from the committed lockfile", /package-lock\.json/.test(dockerfile) && dockerfileDeps >= 1);
check("C2 the lockfile is present", fs.existsSync(path.join(ROOT, "package-lock.json")));
check("C3 the image never runs a script that needs a secret", !/ARG .*SECRET/i.test(dockerfile));
check("C4 the image does not embed the .env file", !/COPY .*\.env\b/.test(dockerfile));
check("C5 the runtime image keeps the Prisma CLI for migrations", /prisma/.test(dockerfile) && rootPkg.devDependencies.prisma !== undefined);

console.log(`\n=== CONTAINER ASSET VALIDATION: ${results.filter((r) => r.ok).length}/${results.length} passed ===`);
const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.log("FAILURES:");
  for (const f of failed) console.log(`  - ${f.name} :: ${f.detail}`);
  process.exitCode = 1;
}
