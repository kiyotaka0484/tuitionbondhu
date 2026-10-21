import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/app.js";
import { PASSWORD } from "./helpers.js";

export const app: Express = createApp();

export type Agent = ReturnType<typeof request.agent>;

export async function loginAs(email: string): Promise<{ agent: Agent; csrfToken: string }> {
  const agent = request.agent(app);
  const response = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD });
  if (response.status !== 200) {
    throw new Error(`Login failed for ${email}: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return { agent, csrfToken: response.body.data.csrfToken as string };
}

export function withTenant(agent: Agent, csrfToken: string, slug: string) {
  const base = (path: string) => (path.startsWith("/api/") ? path : `/api/v1${path}`);
  return {
    get: (path: string) => agent.get(base(path)).set("x-tenant-slug", slug),
    post: (path: string, body?: unknown) =>
      agent.post(base(path)).set("x-tenant-slug", slug).set("x-csrf-token", csrfToken).send(body ?? {}),
    patch: (path: string, body?: unknown) =>
      agent.patch(base(path)).set("x-tenant-slug", slug).set("x-csrf-token", csrfToken).send(body ?? {}),
    delete: (path: string) =>
      agent.delete(base(path)).set("x-tenant-slug", slug).set("x-csrf-token", csrfToken),
  };
}
