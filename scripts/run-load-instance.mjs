process.env.NODE_ENV = "production";
process.env.PORT = "4200";
process.env.APP_URL = "http://127.0.0.1:4200";
process.env.WEB_URL = "http://127.0.0.1:4200";
process.env.CORS_ORIGINS = "http://127.0.0.1:4200";
process.env.DATABASE_URL = "postgresql://tuitionbondhu@127.0.0.1:55432/tuitionbondhu?schema=public&connection_limit=10";
process.env.DATABASE_CONNECTION_LIMIT = "10";
process.env.SESSION_SECRET = "a-runtime-simulation-session-secret-of-32-plus-characters";
process.env.TOKEN_PEPPER = "a-runtime-simulation-token-pepper";
process.env.COOKIE_SECURE = "true";
process.env.TRUST_PROXY = "true";
// Raised on this test instance only, so the application itself is measured
// rather than the rate limiter.
process.env.RATE_LIMIT_MAX = "1000000";
process.env.RATE_LIMIT_WINDOW_MS = "60000";
process.env.AUTH_RATE_LIMIT_MAX = "1000";
process.env.EMAIL_PROVIDER = "smtp";
process.env.STORAGE_DIR = process.env.TEMP + "/tb-dockerruntime/storage";
process.env.ALLOW_DEMO_SEED = "false";
process.env.LOG_LEVEL = "warn";
await import("../apps/api/dist/server.js");
