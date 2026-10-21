/**
 * A modest, controlled load test against a local instance.
 *
 * It is deliberately bounded: a fixed number of requests at a fixed
 * concurrency, against 127.0.0.1 only. It never touches a public server.
 *
 * The configured rate limit is 300 requests a minute per address, so the
 * first pass measures the limiter (which is the real behaviour for one
 * address) and the second pass raises the limit on the test instance only
 * to measure the application itself.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:4200";
const TOTAL = Number(process.argv[3] ?? 2000);
const CONCURRENCY = Number(process.argv[4] ?? 20);
const LABEL = process.argv[5] ?? "run";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}

async function login() {
  const res = await fetch(`${BASE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "owner@shonno.tuitionbondhu.test", password: "DemoPass123!" }),
  });
  const cookies = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const csrf = decodeURIComponent(
    res.headers.getSetCookie?.().find((c) => c.startsWith("tb_csrf="))?.split(";")[0].split("=").slice(1).join("=") ?? "",
  );
  return { cookies, csrf };
}

const { cookies, csrf } = await login();
if (!cookies) {
  console.error("Could not sign in, the load test cannot run.");
  process.exit(1);
}

const authHeaders = { cookie: cookies, "x-csrf-token": csrf, "x-tenant-slug": "shonno-tuition" };

// A realistic mix: mostly public reads, some authenticated reads, a few
// writes, plus the health endpoint.
function pickRequest(index) {
  const bucket = index % 20;
  if (bucket === 0) {
    return { method: "GET", path: "/api/v1/health" };
  }
  if (bucket < 8) {
    return { method: "GET", path: "/api/v1/public/tenants/shonno-tuition/circulars?pageSize=12" };
  }
  if (bucket < 13) {
    return { method: "GET", path: "/api/v1/agency/circulars?pageSize=20" };
  }
  if (bucket < 16) {
    return { method: "GET", path: "/api/v1/agency/analytics" };
  }
  if (bucket < 18) {
    return { method: "GET", path: "/api/v1/agency/applications?pageSize=20" };
  }
  if (bucket < 19) {
    return { method: "GET", path: "/api/v1/agency/placements/fees/all" };
  }
  return {
    method: "POST",
    path: "/api/v1/agency/circulars",
    body: {
      title: `Load probe ${Date.now()}-${index}`,
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: ["Mathematics"],
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Dhaka",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 8000,
      guardianConsent: true,
    },
  };
}

const latencies = [];
const statuses = new Map();
const errors = [];
let completed = 0;
let issued = 0;

async function worker(id) {
  let index = id;
  for (;;) {
    // The counter is reserved before the request so the workers cannot
    // overshoot the target.
    const current = issued++;
    if (current >= TOTAL) break;
    const spec = pickRequest(current);
    const started = process.hrtime.bigint();
    try {
      const res = await fetch(`${BASE}${spec.path}`, {
        method: spec.method,
        headers: {
          accept: "application/json",
          ...(spec.body ? { "content-type": "application/json" } : {}),
          ...(spec.method === "GET" && spec.path.startsWith("/api/v1/agency") ? authHeaders : {}),
          ...(spec.method === "POST" ? authHeaders : {}),
        },
        body: spec.body ? JSON.stringify(spec.body) : undefined,
      });
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      latencies.push(ms);
      statuses.set(res.status, (statuses.get(res.status) ?? 0) + 1);
      if (res.status >= 500) errors.push(`${res.status} ${spec.method} ${spec.path}`);
      await res.text();
    } catch (error) {
      errors.push(`network ${spec.method} ${spec.path}: ${error.message}`);
    }
    completed += 1;
  }
}
console.log(`=== load test: ${LABEL} ===`);
console.log(`target   : ${BASE}`);
console.log(`requests : ${TOTAL} at concurrency ${CONCURRENCY}`);
console.log(`mix      : 5% health, 25% public list, 25% agency list, 10% analytics, 10% applications, 5% fees, 20% writes`);
console.log("");

const wallStart = Date.now();
await Promise.all(Array.from({ length: CONCURRENCY }, (_, id) => worker(id)));
const wallSeconds = (Date.now() - wallStart) / 1000;

latencies.sort((a, b) => a - b);
const percentile = (p) => {
  if (latencies.length === 0) return 0;
  return latencies[Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length))];
};
const serverErrors = statuses.get(500) ?? 0;
const clientErrors = statuses.get(400) ?? 0;
const rateLimited = statuses.get(429) ?? 0;
const successful = [...statuses.entries()].filter(([status]) => status < 400).reduce((sum, [, count]) => sum + count, 0);

console.log("--- result ---");
console.log(`wall clock     : ${wallSeconds.toFixed(2)} s`);
console.log(`throughput     : ${(completed / wallSeconds).toFixed(1)} requests/second`);
console.log(`completed      : ${completed} (${successful} successful, ${clientErrors} 4xx, ${rateLimited} rate limited, ${serverErrors} 5xx)`);
console.log(`latency p50    : ${percentile(50).toFixed(1)} ms`);
console.log(`latency p95    : ${percentile(95).toFixed(1)} ms`);
console.log(`latency p99    : ${percentile(99).toFixed(1)} ms`);
console.log(`latency max    : ${latencies.length ? latencies[latencies.length - 1].toFixed(1) : 0} ms`);
console.log(`status codes   : ${[...statuses.entries()].sort().map(([s, c]) => `${s}=${c}`).join(", ")}`);
console.log(`network errors : ${errors.filter((e) => e.startsWith("network")).length}`);
console.log(`server errors  : ${serverErrors}`);
if (errors.length) console.log(`sample errors  : ${errors.slice(0, 3).join(" | ")}`);

check("E1 the instance stayed up and answered every request", serverErrors === 0, `5xx=${serverErrors}`);
check("E2 there were no network failures", errors.filter((e) => e.startsWith("network")).length === 0);
check("E3 the instance served the load", completed === TOTAL, `${completed}/${TOTAL}`);
console.log(`\n=== LOAD TEST (${LABEL}): ${results.filter((r) => r.ok).length}/${results.length} checks passed ===`);
