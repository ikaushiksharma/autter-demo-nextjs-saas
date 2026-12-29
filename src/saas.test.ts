import { describe, expect, test } from "vitest";
import { login, getUserBySession, simulateBrowserRefresh } from "./auth";
import { acceptInvite } from "./invites";
import { invites, projects, users } from "./data";
import {
  getProjectForUser,
  clientValidateProjectName,
  serverValidateProjectName,
} from "./projects";
import { recordUsage } from "./usage";
describe("planted SaaS bugs", () => {
  test.fails("keeps session after refresh", () => {
    login("ada@acme.test");
    simulateBrowserRefresh();
    expect(getUserBySession("valid-session")?.email).toBe("ada@acme.test");
  });
  test.fails("blocks cross-org access", () => {
    expect(getProjectForUser({ orgId: "org_a" }, "prj_b")).toBeNull();
  });
  test("rejects expired invites without creating a user", () => {
    const count = users.length;
    expect(() => acceptInvite("expired-token")).toThrow(/expired/);
    expect(users).toHaveLength(count);
  });
  test("rejects an invite at the exact expiry boundary", () => {
    const invite = invites.find((i) => i.token === "fresh-token")!;
    const originalExpiry = invite.expiresAt;
    const count = users.length;
    try {
      invite.expiresAt = Date.now();
      expect(() => acceptInvite(invite.token)).toThrow(/expired/);
      expect(users).toHaveLength(count);
    } finally {
      invite.expiresAt = originalExpiry;
    }
  });
  test("accepts an unexpired invite", () => {
    const count = users.length;
    try {
      expect(acceptInvite("fresh-token")).toMatchObject({
        email: "new@beta.test", orgId: "org_b", role: "member",
      });
      expect(users).toHaveLength(count + 1);
    } finally {
      users.splice(count);
    }
  });
  test.fails("counts concurrent usage", async () => {
    const project = projects.find((p) => p.id === "prj_a")!;
    project.usage = 40;
    await Promise.all([recordUsage("prj_a", 1), recordUsage("prj_a", 1)]);
    expect(project.usage).toBe(42);
  });
  test("shows validation drift", () => {
    expect(clientValidateProjectName("ok")).toBe(false);
    expect(serverValidateProjectName("ok")).toBe(true);
  });
});
