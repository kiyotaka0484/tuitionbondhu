import { afterAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { app, loginAs, withTenant } from "../client.js";
import {
  closeDatabase,
  createAgency,
  createCircular,
  createGuardian,
  createTutor,
  createUser,
  prisma,
  resetDatabase,
} from "../helpers.js";

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await closeDatabase();
});

describe("tenant isolation", () => {
  it("stops one agency reading another agency's circular", async () => {
    const first = await createAgency({ slug: "agency-one", name: "Agency One" });
    const second = await createAgency({ slug: "agency-two", name: "Agency Two" });
    const firstOwner = await createUser({ email: "one.owner@test.local", tenantId: first.id, role: "AGENCY_OWNER" });
    await createUser({ email: "two.owner@test.local", tenantId: second.id, role: "AGENCY_OWNER" });

    const circularId = await createCircular({
      tenantId: first.id,
      createdById: firstOwner.id,
      title: "Confidential circular",
    });

    const { agent, csrfToken } = await loginAs("two.owner@test.local");
    const response = await withTenant(agent, csrfToken, "agency-two").get(`/agency/circulars/${circularId}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("stops one agency changing another agency's circular", async () => {
    const first = await createAgency({ slug: "iso-one", name: "Iso One" });
    const second = await createAgency({ slug: "iso-two", name: "Iso Two" });
    const firstOwner = await createUser({ email: "iso.one@test.local", tenantId: first.id, role: "AGENCY_OWNER" });
    await createUser({ email: "iso.two@test.local", tenantId: second.id, role: "AGENCY_OWNER" });

    const circularId = await createCircular({
      tenantId: first.id,
      createdById: firstOwner.id,
      title: "Do not touch",
    });

    const { agent, csrfToken } = await loginAs("iso.two@test.local");
    const response = await withTenant(agent, csrfToken, "iso-two").post(`/agency/circulars/${circularId}/publish`);

    expect(response.status).toBe(404);
  });

  it("stops one agency reading another agency's applications", async () => {
    const first = await createAgency({ slug: "app-one", name: "App One" });
    const second = await createAgency({ slug: "app-two", name: "App Two" });
    const firstOwner = await createUser({ email: "app.one@test.local", tenantId: first.id, role: "AGENCY_OWNER" });
    await createUser({ email: "app.two@test.local", tenantId: second.id, role: "AGENCY_OWNER" });

    const tutorProfileId = await createTutor({ email: "iso.tutor@test.local", fullName: "Tutor" });
    const circularId = await createCircular({
      tenantId: first.id,
      createdById: firstOwner.id,
      title: "First agency circular",
    });
    const application = await prisma.tuitionApplication.create({
      data: { tenantId: first.id, circularId, tutorProfileId, status: "SUBMITTED" },
    });

    const { agent, csrfToken } = await loginAs("app.two@test.local");
    const response = await withTenant(agent, csrfToken, "app-two").get(`/agency/applications/${application.id}`);
    expect(response.status).toBe(404);
  });

  it("stops one agency reading another agency's placements", async () => {
    const first = await createAgency({ slug: "pl-one", name: "Pl One" });
    const second = await createAgency({ slug: "pl-two", name: "Pl Two" });
    const firstOwner = await createUser({ email: "pl.one@test.local", tenantId: first.id, role: "AGENCY_OWNER" });
    await createUser({ email: "pl.two@test.local", tenantId: second.id, role: "AGENCY_OWNER" });

    const tutorProfileId = await createTutor({ email: "pl.tutor@test.local", fullName: "Tutor" });
    const guardianProfileId = await createGuardian({ email: "pl.guardian@test.local", fullName: "Guardian" });
    const circularId = await createCircular({
      tenantId: first.id,
      createdById: firstOwner.id,
      title: "Placement circular",
    });
    const placement = await prisma.placement.create({
      data: {
        tenantId: first.id,
        circularId,
        tutorProfileId,
        guardianProfileId,
        agreedSalary: 8000,
        startDate: new Date(),
        status: "CONFIRMED",
      },
    });

    const { agent, csrfToken } = await loginAs("pl.two@test.local");
    const response = await withTenant(agent, csrfToken, "pl-two").get(`/agency/placements/${placement.id}`);
    expect(response.status).toBe(404);
  });

  it("refuses a member of one agency to use another agency's tenant header", async () => {
    const first = await createAgency({ slug: "hdr-one", name: "Hdr One" });
    const second = await createAgency({ slug: "hdr-two", name: "Hdr Two" });
    await createUser({ email: "hdr.one@test.local", tenantId: first.id, role: "AGENCY_OWNER" });

    const { agent, csrfToken } = await loginAs("hdr.one@test.local");
    const response = await withTenant(agent, csrfToken, "hdr-two").get("/agency/circulars");
    expect(response.status).toBe(403);
  });

  it("keeps the public circular lists separate per agency", async () => {
    const first = await createAgency({ slug: "pub-one", name: "Pub One" });
    const second = await createAgency({ slug: "pub-two", name: "Pub Two" });
    const firstOwner = await createUser({ email: "pub.one@test.local", tenantId: first.id, role: "AGENCY_OWNER" });
    const secondOwner = await createUser({ email: "pub.two@test.local", tenantId: second.id, role: "AGENCY_OWNER" });

    await createCircular({ tenantId: first.id, createdById: firstOwner.id, title: "Only in one" });
    await createCircular({ tenantId: second.id, createdById: secondOwner.id, title: "Only in two" });

    const { agent } = await loginAs("pub.one@test.local");
    const one = await agent.get("/api/v1/public/tenants/pub-one/circulars");
    const two = await agent.get("/api/v1/public/tenants/pub-two/circulars");

    expect(one.body.data.circulars).toHaveLength(1);
    expect(one.body.data.circulars[0].title).toBe("Only in one");
    expect(two.body.data.circulars[0].title).toBe("Only in two");
  });

  it("lists the active agencies but not the internal platform tenant", async () => {
    const first = await createAgency({ slug: "listed-agency", name: "Listed Agency" });
    await createAgency({ slug: "listed-two", name: "Listed Two" });

    // The internal platform tenant carries an `internal` flag.
    const platform = await prisma.tenant.create({
      data: {
        slug: "internal-platform",
        name: "Internal Platform",
        portalTitle: "Internal Platform",
        contactEmail: "internal@platform.test",
        contactPhone: "+8801700000000",
        status: "ACTIVE",
        settings: { internal: true } as never,
      },
    });

    // The public agency list needs no account.
    const response = await request(app).get("/api/v1/public/agencies");

    const slugs = (response.body.data.agencies as Array<{ slug: string }>).map((agency) => agency.slug);
    expect(slugs).toContain(first.slug);
    expect(slugs).toContain("listed-two");
    expect(slugs).not.toContain(platform.slug);
  });

  it("does not publish the circulars of a suspended agency", async () => {
    const agency = await createAgency({ slug: "susp-agency", name: "Suspended Agency" });
    const owner = await createUser({ email: "susp.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    await createCircular({ tenantId: agency.id, createdById: owner.id, title: "Hidden circular" });

    await prisma.tenant.update({ where: { id: agency.id }, data: { status: "SUSPENDED" } });

    const { agent } = await loginAs("susp.owner@test.local");
    const response = await agent.get("/api/v1/public/tenants/susp-agency/circulars");
    expect(response.status).toBe(404);
  });

  it("does not expose guardian contact details on a public circular", async () => {
    const agency = await createAgency({ slug: "privacy-agency", name: "Privacy Agency" });
    const owner = await createUser({ email: "privacy.owner@test.local", tenantId: agency.id, role: "AGENCY_OWNER" });
    const guardianProfileId = await createGuardian({
      email: "privacy.guardian@test.local",
      fullName: "Private Guardian",
      tenantId: agency.id,
    });
    await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Public circular",
      guardianProfileId,
    });

    const { agent } = await loginAs("privacy.owner@test.local");
    const response = await agent.get("/api/v1/public/tenants/privacy-agency/circulars");
    const payload = JSON.stringify(response.body);

    expect(response.status).toBe(200);
    expect(payload).not.toContain("Private Guardian");
    expect(payload).not.toContain("privacy.guardian@test.local");
    expect(payload).not.toContain("guardianProfileId");
  });
});
