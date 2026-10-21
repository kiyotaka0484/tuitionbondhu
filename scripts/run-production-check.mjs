// Starts the built API in production mode on port 4100 with a safe
// configuration, so the production serving path can be checked in a browser.
process.env.NODE_ENV = "production";
process.env.PORT = "4100";
process.env.SESSION_SECRET = "a-production-session-secret-of-at-least-32-characters-long";
process.env.TOKEN_PEPPER = "a-production-token-pepper-of-16-plus-characters";
process.env.COOKIE_SECURE = "true";
process.env.EMAIL_PROVIDER = "smtp";
process.env.ALLOW_DEMO_SEED = "false";
process.env.TRUST_PROXY = "true";
await import("../apps/api/dist/server.js");
