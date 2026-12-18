import type { UserRole } from "./types";

/**
 * Menus of the "การใช้งาน" (App Usage) dashboard. The dashboard refers to a menu by its
 * index in this list, so only append — never reorder or remove.
 */
export const USAGE_MENUS = [
  "หน้าหลัก / เอกสาร",
  "สร้างใบรับสินค้า",
  "ชั่งน้ำหนัก / รายละเอียดเอกสาร",
  "งาน SAP",
  "Dashboard",
  "ทีม",
  "Report",
  "Log",
  "ผู้ใช้",
  "โปรไฟล์",
  "คู่มือการใช้งาน",
  "Feedback",
  "การใช้งาน",
] as const;

/** Menu index for a pathname, or -1 for pages that are not tracked (login, print views …). */
export function menuOf(path: string): number {
  const p = path.replace(/\/+$/, "") || "/";
  const under = (base: string) => p === base || p.startsWith(base + "/");
  if (under("/admin/feedback") || under("/feedback")) return 11;
  if (under("/admin/usage")) return 12;
  if (under("/admin") || under("/cancel")) return 3;
  if (p === "/" || under("/home") || under("/item")) return 0;
  if (under("/new")) return 1;
  if (under("/doc")) return 2;
  if (under("/dashboard")) return 4;
  if (under("/team")) return 5;
  if (under("/report")) return p.startsWith("/report/print") ? -1 : 6;
  if (under("/logs")) return 7;
  if (under("/users")) return 8;
  if (under("/profile")) return 9;
  if (under("/guide")) return 10;
  return -1;
}

/** Dashboard "departments" — the weighing system has no department field, so users are grouped by role. */
export const USAGE_DEPTS = [
  { id: "wh", name: "พนักงานคลัง / QC" },
  { id: "sap", name: "Admin SAP" },
  { id: "mgmt", name: "ผู้จัดการ / Admin" },
] as const;

export function deptOf(role: UserRole): "wh" | "sap" | "mgmt" {
  if (role === "operator" || role === "qc") return "wh";
  if (role === "admin_sap") return "sap";
  return "mgmt";
}

export const ROLE_DEPT_LABEL: Record<UserRole, string> = {
  operator: "พนักงานคลัง",
  qc: "QC",
  manager: "ผู้จัดการ",
  admin_sap: "Admin SAP",
  admin_wh: "Admin คลัง",
  admin: "Admin",
};
