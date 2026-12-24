import { describe, it, expect } from "vitest";
import type { UserRole } from "./types";
import {
  canAccessAdminQueue,
  isSapWorker,
  canAccessTeam,
  canAccessItemMaster,
  canAccessDashboard,
  canManageUsers,
  canExportReport,
  seesOnlyOwnDocuments,
  homeRouteFor,
} from "./permissions";

const ALL_ROLES: UserRole[] = ["operator", "qc", "manager", "admin_sap", "admin_wh", "admin"];

describe("canAccessAdminQueue()", () => {
  it.each(["admin_sap", "admin", "qc"] as const)("allows %s", (role) => {
    expect(canAccessAdminQueue(role)).toBe(true);
  });
  it.each(["operator", "manager"] as const)("blocks %s", (role) => {
    expect(canAccessAdminQueue(role)).toBe(false);
  });
});

describe("canAccessTeam()", () => {
  it.each(["qc", "manager", "admin"] as const)("allows %s", (role) => {
    expect(canAccessTeam(role)).toBe(true);
  });
  it.each(["operator", "admin_sap"] as const)("blocks %s", (role) => {
    expect(canAccessTeam(role)).toBe(false);
  });
});

describe("canAccessItemMaster()", () => {
  it.each(["admin", "admin_sap"] as const)("allows %s", (role) => {
    expect(canAccessItemMaster(role)).toBe(true);
  });
  it.each(["operator", "qc", "manager"] as const)("blocks %s", (role) => {
    expect(canAccessItemMaster(role)).toBe(false);
  });
});

describe("canAccessDashboard()", () => {
  it.each(["qc", "manager", "admin_sap", "admin"] as const)("allows %s", (role) => {
    expect(canAccessDashboard(role)).toBe(true);
  });
  it("blocks operator", () => {
    expect(canAccessDashboard("operator")).toBe(false);
  });
});

describe("canManageUsers()", () => {
  it("allows admin only", () => {
    expect(canManageUsers("admin")).toBe(true);
  });
  it.each(["operator", "qc", "manager", "admin_sap"] as const)("blocks %s", (role) => {
    expect(canManageUsers(role)).toBe(false);
  });
});

describe("canExportReport()", () => {
  it.each(["admin", "admin_sap", "manager"] as const)("allows %s", (role) => {
    expect(canExportReport(role)).toBe(true);
  });
  it.each(["operator", "qc"] as const)("blocks %s", (role) => {
    expect(canExportReport(role)).toBe(false);
  });
});


describe("seesOnlyOwnDocuments()", () => {
  it("is true for operator", () => {
    expect(seesOnlyOwnDocuments("operator")).toBe(true);
  });
  it.each(["qc", "manager", "admin_sap", "admin"] as const)(
    "is false for %s (they see all docs)",
    (role) => {
      expect(seesOnlyOwnDocuments(role)).toBe(false);
    }
  );
});

describe("homeRouteFor()", () => {
  it.each([
    ["operator", "/home"],
    ["qc", "/home"],
    ["manager", "/dashboard"],
    ["admin_sap", "/admin"],
    ["admin", "/users"],
  ] as const)("routes %s → %s", (role, expected) => {
    expect(homeRouteFor(role)).toBe(expected);
  });

  it("returns a route for every known UserRole (no missing cases)", () => {
    for (const role of ALL_ROLES) {
      expect(homeRouteFor(role)).toMatch(/^\/[a-z]+$/);
    }
  });
});

describe("admin_wh (AdminWH) — same access as manager", () => {
  const fns = [canAccessAdminQueue, canAccessTeam, canAccessItemMaster, canAccessDashboard, canManageUsers, canExportReport, seesOnlyOwnDocuments];
  it.each(fns.map((f) => [f.name, f] as const))("%s matches manager", (_name, fn) => {
    expect(fn("admin_wh")).toBe(fn("manager"));
  });
  it("lands on the dashboard like a manager", () => {
    expect(homeRouteFor("admin_wh")).toBe("/dashboard");
  });
});

describe("per-person SAP rights (app_metadata.sap_worker)", () => {
  it("lets manager / admin_wh open the SAP queue only when flagged", () => {
    expect(canAccessAdminQueue("manager", isSapWorker({ app_metadata: { sap_worker: true } }))).toBe(true);
    expect(canAccessAdminQueue("admin_wh", isSapWorker({ app_metadata: { sap_worker: true } }))).toBe(true);
    expect(canAccessAdminQueue("manager", isSapWorker({ app_metadata: {} }))).toBe(false);
    expect(canAccessAdminQueue("admin_wh", isSapWorker(null))).toBe(false);
    expect(isSapWorker({ app_metadata: { sap_worker: "true" } })).toBe(false);
  });
});
