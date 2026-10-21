import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { app, loginAs } from "../client.js";
import { closeDatabase, createAgency, createUser, prisma, resetDatabase } from "../helpers.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

describe("authentication", () => {
  it("registers a tutor and never returns the password hash", async () => {
    const response = await request(app).post("/api/v1/auth/register").send({
      accountType: "TUTOR",
      email: "new.tutor@test.local",
      password: "StrongPass123",
      fullName: "নতুন টিউটর",
      phone: "01712345678",
      preferredLocale: "bn",
    });

    expect(response.status).toBe(201);
    expect(response.body.data.user.email).toBe("new.tutor@test.local");
    expect(response.body.data.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
    expect(response.body.data.user.phone).toBe("01712345678");
  });

  it("rejects a weak password", async () => {
    const response = await request(app).post("/api/v1/auth/register").send({
      accountType: "TUTOR",
      email: "weak@test.local",
      password: "short",
      fullName: "Weak",
    });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects an invalid Bangladesh phone number", async () => {
    const response = await request(app).post("/api/v1/auth/register").send({
      accountType: "TUTOR",
      email: "badphone@test.local",
      password: "StrongPass123",
      fullName: "Bad Phone",
      phone: "12345",
    });
    expect(response.status).toBe(422);
  });

  it("does not reveal whether an email is registered", async () => {
    const unknown = await request(app).post("/api/v1/auth/login").send({
      email: "nobody@test.local",
      password: "WrongPass123",
    });
    const agency = await createAgency({ slug: "known-agency", name: "Known Agency" });
    await createUser({ email: "known.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });

    const known = await request(app).post("/api/v1/auth/login").send({
      email: "known.owner@test.local",
      password: "WrongPass123",
    });

    expect(unknown.status).toBe(401);
    expect(known.status).toBe(401);
    expect(unknown.body.error.message).toBe(known.body.error.message);
  });

  it("sets an http-only session cookie and a readable CSRF cookie", async () => {
    const agency = await createAgency({ slug: "cookie-agency", name: "Cookie Agency" });
    await createUser({ email: "cookie.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "cookie.owner@test.local", password: "TestPass123!" });

    expect(response.status).toBe(200);
    const cookies = response.headers["set-cookie"] as unknown as string[];
    const session = cookies.find((cookie) => cookie.startsWith("tb_session="));
    const csrf = cookies.find((cookie) => cookie.startsWith("tb_csrf="));
    expect(session).toContain("HttpOnly");
    expect(session).toContain("SameSite=Lax");
    expect(csrf).toBeDefined();
    expect(csrf).not.toContain("HttpOnly");
  });

  it("rejects a state changing request without a CSRF token", async () => {
    const agency = await createAgency({ slug: "csrf-agency", name: "Csrf Agency" });
    await createUser({ email: "csrf.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent } = await loginAs("csrf.owner@test.local");

    const response = await agent
      .post("/api/v1/agency/circulars")
      .set("x-tenant-slug", "csrf-agency")
      .send({ title: "No CSRF" });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("rejects a request with a wrong CSRF token", async () => {
    const agency = await createAgency({ slug: "csrf2-agency", name: "Csrf2 Agency" });
    await createUser({ email: "csrf2.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent } = await loginAs("csrf2.owner@test.local");

    const response = await agent
      .post("/api/v1/agency/circulars")
      .set("x-tenant-slug", "csrf2-agency")
      .set("x-csrf-token", "not-the-right-token")
      .send({ title: "Bad CSRF" });

    expect(response.status).toBe(403);
  });

  it("ends the session on logout", async () => {
    const agency = await createAgency({ slug: "logout-agency", name: "Logout Agency" });
    await createUser({ email: "logout.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent, csrfToken } = await loginAs("logout.owner@test.local");

    const before = await agent.get("/api/v1/auth/me");
    expect(before.status).toBe(200);

    const logout = await agent.post("/api/v1/auth/logout").set("x-csrf-token", csrfToken).send({});
    expect(logout.status).toBe(200);

    const after = await agent.get("/api/v1/auth/me");
    expect(after.status).toBe(401);
  });

  it("refuses a revoked session", async () => {
    const agency = await createAgency({ slug: "revoke-agency", name: "Revoke Agency" });
    const user = await createUser({ email: "revoke.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent } = await loginAs("revoke.owner@test.local");

    await prisma.session.updateMany({ where: { userId: user.id }, data: { revokedAt: new Date() } });

    const response = await agent.get("/api/v1/auth/me");
    expect(response.status).toBe(401);
  });

  it("refuses an expired session", async () => {
    const agency = await createAgency({ slug: "expire-agency", name: "Expire Agency" });
    const user = await createUser({ email: "expire.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent } = await loginAs("expire.owner@test.local");

    await prisma.session.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await agent.get("/api/v1/auth/me");
    expect(response.status).toBe(401);
  });

  it("resets a password with a valid one time token and signs out other sessions", async () => {
    const agency = await createAgency({ slug: "reset-agency", name: "Reset Agency" });
    const user = await createUser({ email: "reset.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent } = await loginAs("reset.owner@test.local");

    const forgot = await request(app).post("/api/v1/auth/forgot-password").send({ email: user.email });
    expect(forgot.status).toBe(200);
    expect(forgot.body.data.sent).toBe(true);

    const token = (forgot.body.data as { devLink?: string }).devLink?.split("token=")[1];
    expect(token).toBeTruthy();

    const reset = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "BrandNewPass123" });
    expect(reset.status).toBe(200);

    const afterReset = await agent.get("/api/v1/auth/me");
    expect(afterReset.status).toBe(401);

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "BrandNewPass123" });
    expect(login.status).toBe(200);
  });

  it("rejects a password reset with an invalid token", async () => {
    const response = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: "a-token-that-does-not-exist-at-all", password: "BrandNewPass123" });
    expect(response.status).toBe(400);
  });

  it("never accepts a password reset token twice", async () => {
    const agency = await createAgency({ slug: "reset2-agency", name: "Reset2 Agency" });
    const user = await createUser({ email: "reset2.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });

    const forgot = await request(app).post("/api/v1/auth/forgot-password").send({ email: user.email });
    const token = (forgot.body.data as { devLink?: string }).devLink?.split("token=")[1];

    const first = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "BrandNewPass123" });
    const second = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "AnotherPass123" });
    expect(first.status).toBe(200);
    expect(second.status).toBe(400);
  });

  it("refuses a suspended account", async () => {
    const agency = await createAgency({ slug: "suspend-agency", name: "Suspend Agency" });
    const user = await createUser({ email: "suspend.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    await prisma.user.update({ where: { id: user.id }, data: { accountStatus: "SUSPENDED" } });

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "TestPass123!" });
    expect(response.status).toBe(403);
  });
});

describe("authorisation", () => {
  it("refuses an unauthenticated request to a protected route", async () => {
    const response = await request(app).get("/api/v1/agency/circulars");
    expect(response.status).toBe(401);
  });

  it("refuses a staff member the owner only branding route", async () => {
    const agency = await createAgency({ slug: "staff-agency", name: "Staff Agency" });
    await createUser({ email: "staff.member@test.local", tenantId: agency.id, role: "AGENCY_STAFF" });
    const { agent, csrfToken } = await loginAs("staff.member@test.local");

    const response = await agent
      .patch("/api/v1/agency/settings")
      .set("x-tenant-slug", "staff-agency")
      .set("x-csrf-token", csrfToken)
      .send({ name: "Hijacked" });

    expect(response.status).toBe(403);
  });

  it("refuses a non platform administrator the platform routes", async () => {
    const agency = await createAgency({ slug: "notadmin-agency", name: "Not Admin Agency" });
    await createUser({ email: "not.admin@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent } = await loginAs("not.admin@test.local");

    const response = await agent.get("/api/v1/platform/tenants");
    expect(response.status).toBe(403);
  });
});
