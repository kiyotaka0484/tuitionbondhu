import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, createAgency, createCircular, createTutor, createUser, prisma, resetDatabase } from "../helpers.js";
import { app, loginAs, withTenant } from "../client.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

describe("tuition circular lifecycle", () => {
  it("creates a draft circular with a reference code", async () => {
    const agency = await createAgency({ slug: "circ-agency", name: "Circular Agency" });
    await createUser({ email: "circ.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent, csrfToken } = await loginAs("circ.owner@test.local");

    const response = await withTenant(agent, csrfToken, "circ-agency").post("/agency/circulars", {
      title: "Maths and Physics for SSC",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: ["Mathematics", "Physics"],
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Dhaka",
      locality: "Uttara",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 8000,
      guardianConsent: true,
    });

    expect(response.status).toBe(201);
    expect(response.body.data.circular.status).toBe("DRAFT");
    expect(response.body.data.circular.referenceCode).toMatch(/^CIR-/);
    expect(response.body.data.circular.salaryAmount).toBe("8000.00");
  });

  it("rejects a district that does not belong to the division", async () => {
    const agency = await createAgency({ slug: "dist-agency", name: "District Agency" });
    await createUser({ email: "dist.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent, csrfToken } = await loginAs("dist.owner@test.local");

    const response = await withTenant(agent, csrfToken, "dist-agency").post("/agency/circulars", {
      title: "Wrong district",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: ["Mathematics"],
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Sylhet",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 8000,
    });

    expect(response.status).toBe(400);
    expect(response.body.error.message).toContain("district");
  });

  it("requires at least one subject", async () => {
    const agency = await createAgency({ slug: "sub-agency", name: "Subject Agency" });
    await createUser({ email: "sub.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent, csrfToken } = await loginAs("sub.owner@test.local");

    const response = await withTenant(agent, csrfToken, "sub-agency").post("/agency/circulars", {
      title: "No subjects",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: [],
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Dhaka",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 8000,
    });

    expect(response.status).toBe(422);
  });

  it("publishes a draft circular and refuses to publish a cancelled one", async () => {
    const agency = await createAgency({ slug: "pub-agency", name: "Publish Agency" });
    const owner = await createUser({ email: "pub.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Publishable",
      status: "DRAFT",
    });

    const { agent, csrfToken } = await loginAs("pub.owner@test.local");
    const tenant = withTenant(agent, csrfToken, "pub-agency");

    const published = await tenant.post(`/agency/circulars/${circularId}/publish`);
    expect(published.status).toBe(200);
    expect(published.body.data.circular.status).toBe("PUBLISHED");
    expect(published.body.data.circular.publishedAt).toBeTruthy();

    await tenant.post(`/agency/circulars/${circularId}/status`, { status: "CANCELLED" });
    const again = await tenant.post(`/agency/circulars/${circularId}/publish`);
    expect(again.status).toBe(409);
  });

  it("refuses to publish a circular whose deadline has passed", async () => {
    const agency = await createAgency({ slug: "dead-agency", name: "Deadline Agency" });
    const owner = await createUser({ email: "dead.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Expired already",
      status: "DRAFT",
      deadline: new Date(Date.now() - 86400000),
    });

    const { agent, csrfToken } = await loginAs("dead.owner@test.local");
    const response = await withTenant(agent, csrfToken, "dead-agency").post(
      `/agency/circulars/${circularId}/publish`,
    );
    expect(response.status).toBe(400);
  });

  it("reports a possible duplicate when the same circular is created twice", async () => {
    const agency = await createAgency({ slug: "dup2-agency", name: "Duplicate Agency" });
    await createUser({ email: "dup2.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const { agent, csrfToken } = await loginAs("dup2.owner@test.local");
    const tenant = withTenant(agent, csrfToken, "dup2-agency");

    const body = {
      title: "Physics for HSC",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "HSC",
      subjects: ["Physics"],
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Dhaka",
      locality: "Uttara",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 8000,
      guardianConsent: true,
    };

    const first = await tenant.post("/agency/circulars", body);
    expect(first.status).toBe(201);
    expect(first.body.data.potentialDuplicates).toHaveLength(0);

    const second = await tenant.post("/agency/circulars", body);
    expect(second.status).toBe(201);
    expect(second.body.data.potentialDuplicates.length).toBeGreaterThan(0);
  });

  it("filters and paginates the circular list", async () => {
    const agency = await createAgency({ slug: "list-agency", name: "List Agency" });
    const owner = await createUser({ email: "list.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createUser({ email: "list.staff@test.local", tenantId: agency.id, role: "AGENCY_STAFF" });

    await createCircular({ tenantId: agency.id, createdById: owner.id, title: "Chattogram tuition", district: "Chattogram", division: "Chattogram" });
    await createCircular({ tenantId: agency.id, createdById: owner.id, title: "Sylhet tuition", district: "Sylhet", division: "Sylhet" });

    const { agent, csrfToken } = await loginAs("list.staff@test.local");
    const tenant = withTenant(agent, csrfToken, "list-agency");

    const all = await tenant.get("/agency/circulars");
    expect(all.status).toBe(200);
    expect(all.body.data.circulars).toHaveLength(2);
    expect(all.body.data.meta.total).toBe(2);

    const filtered = await tenant.get("/agency/circulars?district=Chattogram");
    expect(filtered.body.data.circulars).toHaveLength(1);
    expect(filtered.body.data.circulars[0].district).toBe("Chattogram");

    const paged = await tenant.get("/agency/circulars?pageSize=1&page=2");
    expect(paged.body.data.circulars).toHaveLength(1);
    expect(paged.body.data.meta.page).toBe(2);
  });

  it("exports the circulars as CSV", async () => {
    const agency = await createAgency({ slug: "csv-agency", name: "Csv Agency" });
    const owner = await createUser({ email: "csv.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createCircular({ tenantId: agency.id, createdById: owner.id, title: "Exported circular" });

    const { agent, csrfToken } = await loginAs("csv.owner@test.local");
    const response = await withTenant(agent, csrfToken, "csv-agency").get("/agency/circulars/export.csv");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/csv");
    expect(response.text).toContain("Exported circular");
  });
});

describe("tutor applications", () => {
  it("lets a tutor apply for a published circular", async () => {
    const agency = await createAgency({ slug: "apply-agency", name: "Apply Agency" });
    const owner = await createUser({ email: "apply.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createTutor({ email: "apply.tutor@test.local", fullName: "Applying Tutor" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Open for applications",
    });

    const { agent, csrfToken } = await loginAs("apply.tutor@test.local");
    const response = await agent
      .post(`/api/v1/tutor/circulars/${circularId}/apply`)
      .set("x-csrf-token", csrfToken)
      .send({ coverMessage: "I teach this subject." });

    expect(response.status).toBe(201);
    expect(response.body.data.application.status).toBe("SUBMITTED");
  });

  it("refuses a second application for the same circular", async () => {
    const agency = await createAgency({ slug: "dup-apply-agency", name: "Dup Apply Agency" });
    const owner = await createUser({ email: "dupapply.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createTutor({ email: "dupapply.tutor@test.local", fullName: "Tutor" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Only one application",
    });

    const { agent, csrfToken } = await loginAs("dupapply.tutor@test.local");
    const first = await agent.post(`/api/v1/tutor/circulars/${circularId}/apply`).set("x-csrf-token", csrfToken).send({});
    const second = await agent.post(`/api/v1/tutor/circulars/${circularId}/apply`).set("x-csrf-token", csrfToken).send({});

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
  });

  it("refuses an application for a circular that is not published", async () => {
    const agency = await createAgency({ slug: "draft-apply-agency", name: "Draft Apply Agency" });
    const owner = await createUser({ email: "draftapply.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createTutor({ email: "draftapply.tutor@test.local", fullName: "Tutor" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Still a draft",
      status: "DRAFT",
    });

    const { agent, csrfToken } = await loginAs("draftapply.tutor@test.local");
    const response = await agent.post(`/api/v1/tutor/circulars/${circularId}/apply`).set("x-csrf-token", csrfToken).send({});
    expect(response.status).toBe(400);
  });

  it("refuses an application after the deadline", async () => {
    const agency = await createAgency({ slug: "late-agency", name: "Late Agency" });
    const owner = await createUser({ email: "late.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createTutor({ email: "late.tutor@test.local", fullName: "Tutor" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Deadline passed",
      deadline: new Date(Date.now() - 1000),
    });

    const { agent, csrfToken } = await loginAs("late.tutor@test.local");
    const response = await agent.post(`/api/v1/tutor/circulars/${circularId}/apply`).set("x-csrf-token", csrfToken).send({});
    expect(response.status).toBe(400);
  });

  it("moves an application through the review states and records the history", async () => {
    const agency = await createAgency({ slug: "review-agency", name: "Review Agency" });
    const owner = await createUser({ email: "review.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const tutorProfileId = await createTutor({ email: "review.tutor@test.local", fullName: "Tutor" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Reviewed circular",
    });
    const application = await prisma.tuitionApplication.create({
      data: { tenantId: agency.id, circularId, tutorProfileId, status: "SUBMITTED" },
    });

    const { agent, csrfToken } = await loginAs("review.owner@test.local");
    const tenant = withTenant(agent, csrfToken, "review-agency");

    const shortlisted = await tenant.patch(`/agency/applications/${application.id}/status`, {
      status: "SHORTLISTED",
      note: "Good experience",
    });
    expect(shortlisted.status).toBe(200);
    expect(shortlisted.body.data.application.status).toBe("SHORTLISTED");

    const illegal = await tenant.patch(`/agency/applications/${application.id}/status`, { status: "SUBMITTED" });
    expect(illegal.status).toBe(409);

    const detail = await tenant.get(`/agency/applications/${application.id}`);
    expect(detail.body.data.application.events.length).toBeGreaterThanOrEqual(1);
    expect(detail.body.data.application.events[0].toStatus).toBe("SHORTLISTED");
    expect(detail.body.data.application.events[0].fromStatus).toBe("SUBMITTED");
    expect(detail.body.data.application.events[0].actorUserId).toBeTruthy();
  });

  it("refuses to set a placement status on an application", async () => {
    const agency = await createAgency({ slug: "plstatus-agency", name: "Placement Status Agency" });
    const owner = await createUser({ email: "plstatus.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const tutorProfileId = await createTutor({ email: "plstatus.tutor@test.local", fullName: "Tutor" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Circular",
    });
    const application = await prisma.tuitionApplication.create({
      data: { tenantId: agency.id, circularId, tutorProfileId, status: "SUBMITTED" },
    });

    const { agent, csrfToken } = await loginAs("plstatus.owner@test.local");
    const response = await withTenant(agent, csrfToken, "plstatus-agency").patch(
      `/agency/applications/${application.id}/status`,
      { status: "PLACEMENT_CONFIRMED" },
    );
    expect(response.status).toBe(409);
  });

  it("notifies the agency when a tutor applies", async () => {
    const agency = await createAgency({ slug: "notify-agency", name: "Notify Agency" });
    const owner = await createUser({ email: "notify.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createTutor({ email: "notify.tutor@test.local", fullName: "Tutor" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Notified circular",
    });

    const { agent, csrfToken } = await loginAs("notify.tutor@test.local");
    await agent.post(`/api/v1/tutor/circulars/${circularId}/apply`).set("x-csrf-token", csrfToken).send({});

    const notifications = await prisma.notification.findMany({
      where: { userId: owner.id, type: "APPLICATION_RECEIVED" },
    });
    expect(notifications.length).toBeGreaterThan(0);
  });
});
