import { describe, expect, it } from "vitest";
import { USAGE_MENUS, deptOf, menuOf } from "./usageMenus";

describe("menuOf", () => {
  it.each([
    ["/", 0], ["/home", 0], ["/item/1110001", 0], ["/new", 1], ["/doc/abc/per-pcs", 2], ["/admin", 3], ["/admin/123", 3],
    ["/cancel", 3], ["/dashboard", 4], ["/team/u1", 5], ["/report", 6], ["/logs", 7], ["/users", 8], ["/profile", 9],
    ["/guide", 10], ["/feedback", 11], ["/admin/feedback", 11], ["/admin/usage", 12],
  ])("%s → %i", (p, m) => expect(menuOf(p)).toBe(m));
  it("does not track login or print views", () => {
    expect(menuOf("/login")).toBe(-1);
    expect(menuOf("/report/print")).toBe(-1);
  });
  it("every index points at a menu", () => expect(USAGE_MENUS).toHaveLength(13));
});

describe("deptOf", () => {
  it("groups roles", () => {
    expect(deptOf("operator")).toBe("wh");
    expect(deptOf("qc")).toBe("wh");
    expect(deptOf("admin_sap")).toBe("sap");
    expect(deptOf("admin")).toBe("mgmt");
  });
});
