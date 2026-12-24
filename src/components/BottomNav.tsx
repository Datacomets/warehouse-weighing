"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import { clsx } from "clsx";
import type { UserRole } from "@/lib/types";
import { createClient } from "@/lib/supabase/client";
import { isSapWorker } from "@/lib/permissions";

/** Cached per page load — whether the signed-in user may open /logs (log_viewers). */
let logViewerCache: Promise<boolean> | null = null;
function checkLogViewer(): Promise<boolean> {
  if (!logViewerCache) {
    const supabase = createClient();
    logViewerCache = supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id;
      if (!uid) return false;
      const { data: row, error } = await supabase.from("log_viewers").select("user_id").eq("user_id", uid).maybeSingle();
      return !error && !!row;
    });
  }
  return logViewerCache;
}

/** Cached per page load — per-person SAP rights (app_metadata.sap_worker) without changing role. */
let sapWorkerCache: Promise<boolean> | null = null;
function checkSapWorker(): Promise<boolean> {
  if (!sapWorkerCache) {
    sapWorkerCache = createClient().auth.getSession().then(({ data }) => isSapWorker(data.session?.user));
  }
  return sapWorkerCache;
}

export function BottomNav({ role }: { role: UserRole }) {
  const path = usePathname();
  const [canLog, setCanLog] = useState(false);
  const [canSap, setCanSap] = useState(false);
  useEffect(() => {
    let alive = true;
    checkLogViewer().then((ok) => alive && setCanLog(ok));
    checkSapWorker().then((ok) => alive && setCanSap(ok));
    return () => {
      alive = false;
    };
  }, []);

  let items: { href: string; icon: string; label: string }[] = [];
  if (role === "operator") {
    items = [
      { href: "/home", icon: "pending_actions", label: "งานของฉัน" },
      { href: "/dashboard", icon: "dashboard", label: "Dashboard" },
      { href: "/profile", icon: "person", label: "โปรไฟล์" },
    ];
  } else if (role === "qc") {
    items = [
      { href: "/home", icon: "pending_actions", label: "เอกสาร" },
      { href: "/team", icon: "groups", label: "ทีม" },
      { href: "/dashboard", icon: "dashboard", label: "Dashboard" },
      { href: "/profile", icon: "person", label: "โปรไฟล์" },
    ];
  } else if (role === "admin_sap") {
    items = [
      { href: "/admin", icon: "task_alt", label: "งาน SAP" },
      { href: "/dashboard", icon: "dashboard", label: "Dashboard" },
      { href: "/profile", icon: "person", label: "โปรไฟล์" },
    ];
  } else if (role === "manager" || role === "admin_wh") {
    items = [
      { href: "/dashboard", icon: "dashboard", label: "Dashboard" },
      { href: "/team", icon: "groups", label: "ทีม" },
      { href: "/home", icon: "list_alt", label: "เอกสาร" },
      { href: "/profile", icon: "person", label: "โปรไฟล์" },
    ];
  } else {
    items = [
      { href: "/users", icon: "group", label: "ผู้ใช้" },
      { href: "/team", icon: "groups", label: "ทีม" },
      { href: "/dashboard", icon: "dashboard", label: "Dashboard" },
      { href: "/profile", icon: "person", label: "โปรไฟล์" },
    ];
  }
  // สิทธิ์งาน SAP รายคน → เพิ่มแท็บ "งาน SAP" ไว้หน้าสุด ถ้ายังไม่มี
  if (canSap && !items.some((i) => i.href === "/admin")) items.unshift({ href: "/admin", icon: "task_alt", label: "งาน SAP" });
  if (role !== "operator") items.splice(items.length - 1, 0, { href: "/report", icon: "summarize", label: "Report" });
  if (canLog) items.splice(items.length - 1, 0, { href: "/logs", icon: "history", label: "Log" });

  return (
    <nav className="fixed bottom-0 left-0 w-full z-40 flex justify-around items-center h-20 pb-safe bg-white/90 backdrop-blur-md shadow-[0_-4px_20px_rgba(0,0,60,0.05)] rounded-t-xl no-print">
      {items.map((it) => {
        const active = path === it.href || path.startsWith(it.href + "/");
        return (
          <Link
            key={it.href}
            href={it.href}
            className={clsx(
              "flex flex-col items-center justify-center gap-1 transition-colors",
              active ? "text-tertiary-fixed-dim scale-105" : "text-outline hover:text-primary"
            )}
          >
            <Icon name={it.icon} filled={active} />
            <span className="text-[10px] font-semibold uppercase tracking-wider">
              {it.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
