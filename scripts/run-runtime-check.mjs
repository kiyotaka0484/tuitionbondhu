// Starts the simulated container runtime in the background on port 4200 so a
// real browser can be pointed at it.
process.env.NODE_ENV = "production";
process.env.PORT = "4200";
process.env.APP_URL = "http://127.0.0.1:4200";
process.env.WEB_URL = "http://127.0.0.1:4200";
process.env.CORS_ORIGINS = "http://127.0.0.1:4200";
process.env.DATABASE_URL =
  "postgresql://tuitionbondhu@127.0.0.1:55432/tuitionbondhu?schema=public&connection_limit=10";
process.env.DATABASE_CONNECTION_LIMIT = "10";
process.env.SESSION_SECRET = "a-runtime-simulation-session-secret-of-32-plus-characters";
process.env.TOKEN_PEPPER = "a-runtime-simulation-token-pepper";
process.env.SESSION_TTL_HOURS = "168";
// The value the Compose file uses by default.
process.env.COOKIE_SECURE = process.env.SIM_COOKIE_SECURE ?? "true";
process.env.TRUST_PROXY = "true";
process.env.EMAIL_PROVIDER = "smtp";
process.env.EMAIL_FROM = "no-reply@example.com";
process.env.STORAGE_DIR =
  process.env.TEMP + "/tb-dockerruntime/storage";
process.env.MAX_UPLOAD_MB = "4";
process.env.CUSTOM_DOMAINS_ENABLED = "false";
process.env.PUBLIC_BASE_DOMAIN = "localhost";
process.env.LOG_LEVEL = "info";
process.env.ALLOW_DEMO_SEED = "false";
await import("../apps/api/dist/server.js");
