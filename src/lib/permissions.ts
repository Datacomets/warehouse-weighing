import type { UserRole } from "./types";

/**
 * Central role-based access spec. Each page's redirect logic should derive
 * from these allow-lists so the permission model stays in one place.
 */

export const ADMIN_QUEUE_ROLES: readonly UserRole[] = ["admin_sap", "admin", "qc"];
export const TEAM_ROLES: readonly UserRole[] = ["qc", "manager", "admin_wh", "admin"];
export const ITEM_MASTER_ROLES: readonly UserRole[] = ["admin", "admin_sap"];
export const DASHBOARD_ROLES: readonly UserRole[] = ["qc", "manager", "admin_wh", "admin_sap", "admin"];
export const EXPORT_REPORT_ROLES: readonly UserRole[] = ["admin", "admin_sap", "admin_wh", "manager"];

/**
 * sapWorker = สิทธิ์งาน SAP รายคน โดยไม่เปลี่ยน Role (เช่น Admin WH / Manager ที่รับเข้า SAP ได้)
 * ตั้งใน Supabase: auth.users.app_metadata.sap_worker = true (ผู้ใช้แก้เองไม่ได้)
 */
export function canAccessAdminQueue(role: UserRole, sapWorker = false): boolean {
  return sapWorker || ADMIN_QUEUE_ROLES.includes(role);
}

/** อ่านสิทธิ์งาน SAP รายคนจาก app_metadata ของผู้ใช้ที่ล็อกอิน */
export function isSapWorker(user: { app_metadata?: Record<string, unknown> } | null | undefined): boolean {
  return user?.app_metadata?.sap_worker === true;
}

export function canAccessTeam(role: UserRole): boolean {
  return TEAM_ROLES.includes(role);
}

export function canAccessItemMaster(role: UserRole): boolean {
  return ITEM_MASTER_ROLES.includes(role);
}

export function canAccessDashboard(role: UserRole): boolean {
  return DASHBOARD_ROLES.includes(role);
}

export function canManageUsers(role: UserRole): boolean {
  return role === "admin";
}

export function canExportReport(role: UserRole): boolean {
  return EXPORT_REPORT_ROLES.includes(role);
}

/** Only operators are scoped to their own documents on /home. */
export function seesOnlyOwnDocuments(role: UserRole): boolean {
  return role === "operator";
}

/** Landing redirect for `/` — depends on role's primary responsibility. */
export function homeRouteFor(role: UserRole): string {
  switch (role) {
    case "admin_sap":
      return "/admin";
    case "manager":
    case "admin_wh":
      return "/dashboard";
    case "admin":
      return "/users";
    case "qc":
    case "operator":
    default:
      return "/home";
  }
}
