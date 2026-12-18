"use client";
/**
 * Mounted once in the root layout, for signed-in users only:
 *   - the COMETS Feedback floating button (everyone) and new-feedback alerts (Admin only)
 *   - usage tracking for the Admin "การใช้งาน" dashboard: which menu was opened and how long it took to show
 */
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { FeedbackButton, FeedbackInboxNotifier } from "@/components/FeedbackButton";
import { FEEDBACK_APP_ID, FEEDBACK_APP_NAME } from "@/lib/feedbackApp";
import { menuOf, ROLE_DEPT_LABEL } from "@/lib/usageMenus";
import type { UserRole } from "@/lib/types";

type Me = { id: string; name: string; role: UserRole };

function send(body: Record<string, unknown>) {
  try {
    fetch("/api/usage", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* usage tracking never breaks the page */
  }
}

export function AppExtras() {
  const [me, setMe] = useState<Me | null>(null);
  const path = usePathname();
  const router = useRouter();
  const lastClick = useRef<number | null>(null);
  const firstLoad = useRef(true);
  // phone / tablet: start as the small round AkeEgg button (no "Feedback" label); computer: full button
  const [small, setSmall] = useState<boolean | null>(null); // null = not measured yet
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const on = () => setSmall(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // who is signed in (re-checked when the session changes: login / logout)
  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    const load = async () => {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return alive && setMe(null);
      const { data: p } = await supabase.from("profiles").select("id, full_name, role, active").eq("id", uid).maybeSingle();
      if (alive) setMe(p && p.active ? { id: p.id, name: p.full_name, role: p.role as UserRole } : null);
    };
    load();
    const { data: sub } = supabase.auth.onAuthStateChange(() => load());
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // remember the moment of the last click / Enter — the start of an in-app navigation
  useEffect(() => {
    const mark = () => (lastClick.current = performance.now());
    const key = (e: KeyboardEvent) => e.key === "Enter" && mark();
    document.addEventListener("click", mark, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("click", mark, true);
      document.removeEventListener("keydown", key, true);
    };
  }, []);

  // one "view" per menu opened, plus how long the page took to appear
  useEffect(() => {
    if (!me) return;
    const m = menuOf(path);
    if (m < 0) return;
    send({ k: "view", m });
    const started = firstLoad.current ? 0 : lastClick.current;
    firstLoad.current = false;
    lastClick.current = null;
    if (started === null) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const ms = performance.now() - started;
        if (ms >= 0 && ms < 60000) send({ k: "perf", m, ms });
      }),
    );
  }, [path, me]);

  if (!me || small === null || path.startsWith("/login") || path.startsWith("/report/print")) return null;
  const user = { id: me.id, name: me.name, department: ROLE_DEPT_LABEL[me.role] };
  return (
    <>
      <FeedbackButton
        key={small ? "small" : "full"} // minimized is read only when the widget starts
        appId={FEEDBACK_APP_ID}
        appName={FEEDBACK_APP_NAME}
        adapter="webhook"
        endpoint="/api/feedback"
        historyEndpoint="/api/feedback"
        // bottom-right, stacked above the page FABs (+ สร้างใบรับ / Export: bottom-24 right-6, h-14) and the bottom nav
        position="bottom-right"
        offset={164}
        minimized={small}
        user={user}
      />
      {me.role === "admin" && (
        <FeedbackInboxNotifier
          appId={FEEDBACK_APP_ID}
          appName={FEEDBACK_APP_NAME}
          endpoint="/api/feedback?scope=inbox"
          onOpen={(r) => router.push(`/admin/feedback?id=${encodeURIComponent(r.id)}`)}
          onOpenAll={() => router.push("/admin/feedback")}
        />
      )}
    </>
  );
}
