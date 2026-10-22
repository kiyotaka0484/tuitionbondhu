import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, createAgency, createCircular, createGuardian, createTutor, createUser, prisma, resetDatabase } from "../helpers.js";
import { app, loginAs, withTenant } from "../client.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

type PlacementSetup = {
  agencySlug: string;
  applicationId: string;
  circularId: string;
  tutorProfileId: string;
  guardianProfileId: string;
};

async function setupPlacement(agencySlug: string, feeAmount = 2500): Promise<PlacementSetup> {
  const agency = await createAgency({ slug: agencySlug, name: "Placement Agency", feeAmount });
  const owner = await createUser({ email: `owner@${agencySlug}.test`, tenantId: agency.id, role: "AGENCY_OWNER" });
  const tutorProfileId = await createTutor({ email: `tutor@${agencySlug}.test`, fullName: "Tutor" });
  const guardianProfileId = await createGuardian({ email: `guardian@${agencySlug}.test`, fullName: "Guardian" });
  const circularId = await createCircular({
    tenantId: agency.id,
    createdById: owner.id,
    title: "Placement circular",
  });
  const application = await prisma.tuitionApplication.create({
    data: { tenantId: agency.id, circularId, tutorProfileId, status: "SHORTLISTED" },
  });
  return {
    agencySlug,
    applicationId: application.id,
    circularId,
    tutorProfileId,
    guardianProfileId,
  };
}

describe("placement and media fee", () => {
  it("records a placement and calculates the fee from the agency policy", async () => {
    const setup = await setupPlacement("place-agency", 2500);
    const { agent, csrfToken } = await loginAs("owner@place-agency.test");

    const response = await withTenant(agent, csrfToken, "place-agency").post("/agency/placements", {
      applicationId: setup.applicationId,
      circularId: setup.circularId,
      tutorProfileId: setup.tutorProfileId,
      guardianProfileId: setup.guardianProfileId,
      agreedSalary: 9000,
      startDate: new Date(Date.now() + 7 * 86400000).toISOString(),
    });

    expect(response.status).toBe(201);
    expect(response.body.data.placement.status).toBe("PENDING_CONFIRMATION");
    expect(response.body.data.placement.agreedSalary).toBe("9000.00");
    expect(response.body.data.fee.total).toBe("2500.00");
    expect(response.body.data.fee.policyVersion).toBe(1);
  });

  it("marks the application as a confirmed placement and the circular as filled", async () => {
    const setup = await setupPlacement("place-flow-agency");
    const { agent, csrfToken } = await loginAs("owner@place-flow-agency.test");

    await withTenant(agent, csrfToken, "place-flow-agency").post("/agency/placements", {
      applicationId: setup.applicationId,
      circularId: setup.circularId,
      tutorProfileId: setup.tutorProfileId,
      guardianProfileId: setup.guardianProfileId,
      agreedSalary: 9000,
      startDate: new Date().toISOString(),
    });

    const application = await prisma.tuitionApplication.findUnique({ where: { id: setup.applicationId } });
    expect(application?.status).toBe("PLACEMENT_CONFIRMED");

    const circular = await prisma.tuitionCircular.findUnique({ where: { id: setup.circularId } });
    expect(circular?.status).toBe("FILLED");
  });

  it("refuses a duplicate placement for the same tutor and circular", async () => {
    const setup = await setupPlacement("place-dup-agency");
    const { agent, csrfToken } = await loginAs("owner@place-dup-agency.test");
    const tenant = withTenant(agent, csrfToken, "place-dup-agency");
    const body = {
      applicationId: setup.applicationId,
      circularId: setup.circularId,
      tutorProfileId: setup.tutorProfileId,
      guardianProfileId: setup.guardianProfileId,
      agreedSalary: 9000,
      startDate: new Date().toISOString(),
    };

    expect((await tenant.post("/agency/placements", body)).status).toBe(201);
    expect((await tenant.post("/agency/placements", body)).status).toBe(409);
  });

  it("moves a placement through its lifecycle and refuses an illegal move", async () => {
    const setup = await setupPlacement("place-status-agency");
    const { agent, csrfToken } = await loginAs("owner@place-status-agency.test");
    const tenant = withTenant(agent, csrfToken, "place-status-agency");

    const created = await tenant.post("/agency/placements", {
      applicationId: setup.applicationId,
      circularId: setup.circularId,
      tutorProfileId: setup.tutorProfileId,
      guardianProfileId: setup.guardianProfileId,
      agreedSalary: 9000,
      startDate: new Date().toISOString(),
    });
    const placementId = created.body.data.placement.id;

    const illegal = await tenant.patch(`/agency/placements/${placementId}/status`, { status: "COMPLETED" });
    expect(illegal.status).toBe(409);

    const confirmed = await tenant.patch(`/agency/placements/${placementId}/status`, { status: "CONFIRMED" });
    expect(confirmed.status).toBe(200);

    const active = await tenant.patch(`/agency/placements/${placementId}/status`, { status: "ACTIVE" });
    expect(active.status).toBe(200);

    const completed = await tenant.patch(`/agency/placements/${placementId}/status`, { status: "COMPLETED" });
    expect(completed.status).toBe(200);
  });

  it("refuses to mark a fee as paid without a payment method and a reference", async () => {
    const setup = await setupPlacement("fee-agency");
    const { agent, csrfToken } = await loginAs("owner@fee-agency.test");
    const tenant = withTenant(agent, csrfToken, "fee-agency");

    const created = await tenant.post("/agency/placements", {
      applicationId: setup.applicationId,
      circularId: setup.circularId,
      tutorProfileId: setup.tutorProfileId,
      guardianProfileId: setup.guardianProfileId,
      agreedSalary: 9000,
      startDate: new Date().toISOString(),
    });

    const fees = await tenant.get("/agency/placements/fees/all");
    const fee = fees.body.data.fees.find(
      (entry: { placementId: string }) => entry.placementId === created.body.data.placement.id,
    );

    const withoutEvidence = await tenant.patch(`/agency/placements/fees/${fee.id}`, { status: "PAID" });
    expect(withoutEvidence.status).toBe(400);

    const withEvidence = await tenant.patch(`/agency/placements/fees/${fee.id}`, {
      status: "PAID",
      paymentMethod: "BKASH",
      paymentReference: "TX-12345",
      paymentNote: "Cash received at the office",
    });
    expect(withEvidence.status).toBe(200);
    expect(withEvidence.body.data.fee.status).toBe("PAID");
    expect(withEvidence.body.data.fee.paymentReference).toBe("TX-12345");
  });

  it("refuses a payment reference that is too short", async () => {
    const setup = await setupPlacement("fee-short-agency");
    const { agent, csrfToken } = await loginAs("owner@fee-short-agency.test");
    const tenant = withTenant(agent, csrfToken, "fee-short-agency");

    await tenant.post("/agency/placements", {
      applicationId: setup.applicationId,
      circularId: setup.circularId,
      tutorProfileId: setup.tutorProfileId,
      guardianProfileId: setup.guardianProfileId,
      agreedSalary: 9000,
      startDate: new Date().toISOString(),
    });

    const fees = await tenant.get("/agency/placements/fees/all");
    const fee = fees.body.data.fees[0];
    const response = await tenant.patch(`/agency/placements/fees/${fee.id}`, {
      status: "PAID",
      paymentMethod: "MANUAL_CASH",
      paymentReference: "x",
    });
    expect(response.status).toBe(400);
  });

  it("keeps the outstanding amount in the agency fee summary", async () => {
    const setup = await setupPlacement("fee-summary-agency", 3000);
    const { agent, csrfToken } = await loginAs("owner@fee-summary-agency.test");
    const tenant = withTenant(agent, csrfToken, "fee-summary-agency");

    await tenant.post("/agency/placements", {
      applicationId: setup.applicationId,
      circularId: setup.circularId,
      tutorProfileId: setup.tutorProfileId,
      guardianProfileId: setup.guardianProfileId,
      agreedSalary: 9000,
      startDate: new Date().toISOString(),
    });

    const fees = await tenant.get("/agency/placements/fees/all");
    expect(fees.body.data.summary.totalBilled).toBe("3000.00");
    expect(fees.body.data.summary.totalCollected).toBe("0.00");
    expect(fees.body.data.summary.outstanding).toBe("3000.00");

    const fee = fees.body.data.fees[0];
    await tenant.patch(`/agency/placements/fees/${fee.id}`, {
      status: "PAID",
      paymentMethod: "BKASH",
      paymentReference: "TX-99999",
    });

    const after = await tenant.get("/agency/placements/fees/all");
    expect(after.body.data.summary.totalCollected).toBe("3000.00");
    expect(after.body.data.summary.outstanding).toBe("0.00");
  });

  it("refuses a staff member to record a payment when the owner did not allow it", async () => {
    const setup = await setupPlacement("fee-perm-agency");
    await createUser({
      email: "staff@fee-perm-agency.test",
      tenantId: (await prisma.tenant.findUnique({ where: { slug: "fee-perm-agency" } }))!.id,
      role: "AGENCY_STAFF",
    });

    const { agent, csrfToken } = await loginAs("owner@fee-perm-agency.test");
    const tenant = withTenant(agent, csrfToken, "fee-perm-agency");
    await tenant.post("/agency/placements", {
      applicationId: setup.applicationId,
      circularId: setup.circularId,
      tutorProfileId: setup.tutorProfileId,
      guardianProfileId: setup.guardianProfileId,
      agreedSalary: 9000,
      startDate: new Date().toISOString(),
    });

    const fees = await tenant.get("/agency/placements/fees/all");
    const fee = fees.body.data.fees[0];

    const staffSession = await loginAs("staff@fee-perm-agency.test");
    const staffTenant = withTenant(staffSession.agent, staffSession.csrfToken, "fee-perm-agency");
    const response = await staffTenant.patch(`/agency/placements/fees/${fee.id}`, {
      status: "PAID",
      paymentMethod: "BKASH",
      paymentReference: "TX-00000",
    });

    expect(response.status).toBe(403);
  });
});

describe("agency analytics", () => {
  it("derives the dashboard numbers from the database", async () => {
    const setup = await setupPlacement("analytics-agency", 1500);
    const { agent, csrfToken } = await loginAs("owner@analytics-agency.test");
    const tenant = withTenant(agent, csrfToken, "analytics-agency");

    await tenant.post("/agency/placements", {
      applicationId: setup.applicationId,
      circularId: setup.circularId,
      tutorProfileId: setup.tutorProfileId,
      guardianProfileId: setup.guardianProfileId,
      agreedSalary: 9000,
      startDate: new Date().toISOString(),
    });

    const analytics = await tenant.get("/agency/analytics");
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.circulars.total).toBeGreaterThanOrEqual(1);
    expect(analytics.body.data.applications.total).toBe(1);
    expect(analytics.body.data.placements.total).toBe(1);
    expect(analytics.body.data.fees.billed).toBe("1500.00");
    expect(analytics.body.data.trends.applications.length).toBeGreaterThan(0);
  });

  it("lists a published circular without applications as a low response circular", async () => {
    const agency = await createAgency({ slug: "low-agency", name: "Low Agency" });
    const owner = await createUser({ email: "owner@low-agency.test", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createCircular({ tenantId: agency.id, createdById: owner.id, title: "Nobody applied" });

    const { agent, csrfToken } = await loginAs("owner@low-agency.test");
    const analytics = await withTenant(agent, csrfToken, "low-agency").get("/agency/analytics");
    expect(analytics.body.data.lowResponseCirculars.length).toBe(1);
    expect(analytics.body.data.lowResponseCirculars[0].title).toBe("Nobody applied");
  });

  it("allows an agency staff member to load analytics", async () => {
    const agency = await createAgency({ slug: "analytics-staff-agency", name: "Analytics Staff Agency" });
    await createUser({ email: "staff@analytics-staff-agency.test", tenantId: agency.id, role: "AGENCY_STAFF" });

    const { agent, csrfToken } = await loginAs("staff@analytics-staff-agency.test");
    const analytics = await withTenant(agent, csrfToken, "analytics-staff-agency").get("/agency/analytics");

    expect(analytics.status).toBe(200);
    expect(analytics.body.data.circulars.total).toBe(0);
  });

  it("keeps platform administrators out of agency analytics", async () => {
    const agency = await createAgency({ slug: "analytics-platform-agency", name: "Analytics Platform Agency" });
    const platform = await createAgency({ slug: "analytics-platform", name: "Analytics Platform" });
    await createUser({ email: "admin@analytics-platform.test", tenantId: platform.id, role: "PLATFORM_ADMIN" });

    const { agent, csrfToken } = await loginAs("admin@analytics-platform.test");
    const analytics = await withTenant(agent, csrfToken, agency.slug).get("/agency/analytics");

    expect(analytics.status).toBe(403);
    expect(analytics.body.error.code).toBe("FORBIDDEN");
  });
});

describe("moderation and privacy requests", () => {
  it("lets a user report a circular and lets the agency resolve it", async () => {
    const agency = await createAgency({ slug: "mod-agency", name: "Moderation Agency" });
    const owner = await createUser({ email: "owner@mod-agency.test", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createTutor({ email: "reporter@mod-agency.test", fullName: "Reporter" });
    const circularId = await createCircular({ tenantId: agency.id, createdById: owner.id, title: "Reported" });

    const reporter = await loginAs("reporter@mod-agency.test");
    const report = await reporter.agent
      .post("/api/v1/reports")
      .set("x-csrf-token", reporter.csrfToken)
      .send({
        subject: "CIRCULAR",
        reportedEntityId: circularId,
        reason: "DUPLICATE_CIRCULAR",
        description: "The same circular is published twice.",
        tenantId: agency.id,
      });
    expect(report.status).toBe(201);

    const ownerSession = await loginAs("owner@mod-agency.test");
    const tenant = withTenant(ownerSession.agent, ownerSession.csrfToken, "mod-agency");
    const queue = await tenant.get("/agency/moderation");
    expect(queue.body.data.reports).toHaveLength(1);

    const resolved = await tenant.patch(`/agency/moderation/${report.body.data.report.id}`, {
      status: "RESOLVED",
      resolutionNote: "Checked and handled.",
    });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.report.status).toBe("RESOLVED");
  });

  it("lets a user request a data export and a data deletion", async () => {
    const agency = await createAgency({ slug: "privacy-agency2", name: "Privacy Agency" });
    await createTutor({ email: "privacy.tutor@test.local", fullName: "Privacy Tutor" });

    const { agent, csrfToken } = await loginAs("privacy.tutor@test.local");
    const exportRequest = await agent.post("/api/v1/tutor/export-request").set("x-csrf-token", csrfToken).send({});
    expect(exportRequest.status).toBe(201);
    expect(exportRequest.body.data.request.status).toBe("IN_PROGRESS");

    const deletionRequest = await agent.post("/api/v1/tutor/deletion-request").set("x-csrf-token", csrfToken).send({});
    expect(deletionRequest.status).toBe(201);
    expect(deletionRequest.body.data.request.status).toBe("PENDING");
  });
});

describe("platform administration", () => {
  it("lets a platform administrator suspend an agency and audits the action", async () => {
    const agency = await createAgency({ slug: "plat-agency", name: "Platform Agency" });
    const platform = await createAgency({ slug: "platform", name: "Platform" });
    await createUser({ email: "admin@plat.test", tenantId: platform.id, role: "PLATFORM_ADMIN" });

    const { agent, csrfToken } = await loginAs("admin@plat.test");
    const response = await agent
      .patch(`/api/v1/platform/tenants/${agency.id}/status`)
      .set("x-csrf-token", csrfToken)
      .send({ status: "SUSPENDED", reason: "Abuse report" });

    expect(response.status).toBe(200);
    expect(response.body.data.tenant.status).toBe("SUSPENDED");

    const audit = await prisma.auditLog.findFirst({
      where: { action: "platform.tenant_suspended", entityId: agency.id },
    });
    expect(audit).toBeTruthy();
    expect(audit?.actorUserId).toBeTruthy();
  });

  it("signs out the staff of a suspended agency", async () => {
    const agency = await createAgency({ slug: "plat-signout", name: "Signout Agency" });
    const platform = await createAgency({ slug: "platform2", name: "Platform 2" });
    await createUser({ email: "admin@signout.test", tenantId: platform.id, role: "PLATFORM_ADMIN" });
    await createUser({ email: "staff@signout.test", tenantId: agency.id, role: "AGENCY_STAFF" });

    const staff = await loginAs("staff@signout.test");
    const before = await staff.agent.get("/api/v1/auth/me");
    expect(before.status).toBe(200);

    const admin = await loginAs("admin@signout.test");
    await admin.agent
      .patch(`/api/v1/platform/tenants/${agency.id}/status`)
      .set("x-csrf-token", admin.csrfToken)
      .send({ status: "SUSPENDED" });

    const after = await staff.agent.get("/api/v1/auth/me");
    expect(after.status).toBe(401);
  });

  it("reports the platform health", async () => {
    const platform = await createAgency({ slug: "platform3", name: "Platform 3" });
    await createUser({ email: "admin@health.test", tenantId: platform.id, role: "PLATFORM_ADMIN" });

    const { agent } = await loginAs("admin@health.test");
    const response = await agent.get("/api/v1/platform/health");

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("healthy");
    expect(response.body.data.database).toBe("ok");
    expect(response.body.data.counts.tenants).toBeGreaterThan(0);
  });
});
