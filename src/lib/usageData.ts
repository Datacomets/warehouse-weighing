/**
 * Real data for the standard COMETS "App Usage Dashboard" (src/lib/usage-template.html is the kit file, unchanged
 * except for its CONFIG block, which is filled in here; the data goes into <script id="usage-data">).
 *
 * Sources (all read with the service role, server side only):
 *   profiles      users, roles (grouped as departments), active / inactive
 *   audit_log     login + document actions (create, submit, edit, SAP close, photos …)
 *   gr_documents  cancellations and documents still waiting for SAP
 *   usage_events  menus opened and page load time (from /api/usage, new in 0014)
 *   feedback      COMETS Feedback (new in 0014)
 * Not recorded by this system yet → the dashboard shows "ยังไม่มีข้อมูลส่วนนี้":
 *   failed logins (security), errors / downtime (stability).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deptOf, menuOf, USAGE_DEPTS, USAGE_MENUS } from "./usageMenus";
import { FEEDBACK_APP_ID } from "./feedbackApp";
import type { UserRole } from "./types";

const DAYS = 200; // the dashboard reads 191 days
const GAP = 30; // minutes of inactivity that end a session

/** Bangkok local "YYYY-MM-DDTHH:MM" */
function th(iso: string): string {
  return new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 16);
}
const toMin = (t: string) => Math.floor(Date.parse(t + ":00Z") / 60000);

async function all<T>(db: SupabaseClient, table: string, cols: string, since?: { col: string; iso: string }): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select(cols).order("id", { ascending: true }).range(from, from + 999);
    if (since) q = q.gte(since.col, since.iso);
    const { data, error } = await q;
    if (error) {
      if (/does not exist|schema cache/i.test(error.message)) return out; // table not created yet (0014 not run)
      throw new Error(`${table}: ${error.message}`);
    }
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return out;
  }
}

// audit_log action → dashboard action slot
// [0 เข้าสู่ระบบ, 1 เรียกดู, 2 สร้าง/บันทึก, 3 แก้ไข, 4 ยกเลิก, 5 รูป, 6 Export]
const SLOT: Record<string, number> = {
  create_doc: 2,
  submit_work: 2,
  edit_header: 3,
  edit_remainder: 3,
  unlock: 3,
  reopen_completed: 3,
  recall_submission: 3,
  complete_sap: 3,
  add_item_photo: 5,
  delete_item_photo: 5,
};

type Ev =
  | { t: "login" }
  | { t: "act"; s: number; action: string; doc: string | null }
  | { t: "cancel" }
  | { t: "view"; menu: number }
  | { t: "perf"; menu: number; ms: number };
type Timed = Ev & { at: string; m: number; ts: number };

export async function usageData() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const sinceIso = new Date(Date.now() - DAYS * 864e5).toISOString();

  const [profiles, audit, docs, usage, feedback] = await Promise.all([
    all<{ id: string; full_name: string; role: UserRole; active: boolean; created_at: string }>(db, "profiles", "id, full_name, role, active, created_at"),
    all<{ actor: string | null; action: string; document_id: string | null; created_at: string }>(db, "audit_log", "id, actor, action, document_id, created_at", { col: "created_at", iso: sinceIso }),
    all<{ id: string; status: string; cancelled_at: string | null; cancelled_by: string | null }>(db, "gr_documents", "id, status, cancelled_at, cancelled_by"),
    all<{ at: string; user_id: string; kind: string; menu: number; ms: number | null }>(db, "usage_events", "id, at, user_id, kind, menu, ms", { col: "at", iso: sinceIso }),
    all<any>(db, "feedback", "id, app_id, created_at, user_id, message, status, page_url"),
  ]);

  const events = new Map<string, Timed[]>();
  const add = (uid: string | null, iso: string | null, e: Ev) => {
    if (!uid || !iso) return;
    const at = th(iso);
    (events.get(uid) ?? events.set(uid, []).get(uid)!).push({ ...e, at, m: toMin(at), ts: Date.parse(iso) } as Timed);
  };
  for (const r of audit) {
    if (r.action === "login") add(r.actor, r.created_at, { t: "login" });
    else if (SLOT[r.action] !== undefined) add(r.actor, r.created_at, { t: "act", s: SLOT[r.action], action: r.action, doc: r.document_id });
  }
  for (const d of docs) if (d.cancelled_at && d.cancelled_at >= sinceIso) add(d.cancelled_by, d.cancelled_at, { t: "cancel" });
  for (const u of usage) {
    if (u.kind === "view") add(u.user_id, u.at, { t: "view", menu: u.menu });
    else if (u.kind === "perf" && u.ms != null) add(u.user_id, u.at, { t: "perf", menu: u.menu, ms: u.ms });
  }

  // workflow: [ส่งงาน, ปิดงาน SAP แล้ว, ยกเลิก, รอนำเข้า SAP, วันรวมจากส่งงาน→ปิดงาน SAP]
  const pendingDocs = new Set(docs.filter((d) => d.status === "pending_sap" && !d.cancelled_at).map((d) => d.id));
  const lastSubmit = new Map<string, number>(); // doc → time of its latest submit (ms), in time order
  for (const r of [...audit].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))) {
    if (r.action === "submit_work" && r.document_id) lastSubmit.set(r.document_id, Date.parse(r.created_at));
  }

  type Session = {
    date: string; time: string; user: string; minutes: number; pages: [number, number][];
    actions: number[]; search: number; print: number; workflow: number[]; responseMs?: [number, number][];
  };
  const sessions: Session[] = [];
  const submitSeen = new Map<string, number>(); // doc → submit time seen while walking (for SAP lead time)
  for (const [uid, list] of events) {
    list.sort((a, b) => a.ts - b.ts);
    let cur: null | { first: string; firstM: number; lastM: number; ac: number[]; wf: number[]; views: { menu: number; min: number }[]; pms: [number, number][]; subs: Timed[] } = null;
    const close = () => {
      if (!cur) return;
      const pg: [number, number][] = [];
      for (const v of cur.views) {
        const last = pg[pg.length - 1];
        if (last && last[0] === v.menu) last[1] += v.min;
        else pg.push([v.menu, v.min]);
      }
      const s: Session = {
        date: cur.first.slice(0, 10), time: cur.first.slice(11, 16), user: uid, minutes: Math.max(1, cur.lastM - cur.firstM),
        pages: pg.map(([a, b]) => [a, Math.max(1, b)]), actions: cur.ac, search: 0, print: 0, workflow: cur.wf,
      };
      if (cur.pms.length) s.responseMs = cur.pms;
      sessions.push(s);
      cur = null;
    };
    list.forEach((e, i) => {
      if (e.t === "perf") {
        if (cur && e.m - cur.lastM <= GAP) cur.pms.push([e.menu, e.ms]);
        return;
      }
      if (!cur || e.t === "login" || e.m - cur.lastM > GAP) {
        close();
        cur = { first: e.at, firstM: e.m, lastM: e.m, ac: [1, 0, 0, 0, 0, 0, 0], wf: [0, 0, 0, 0, 0], views: [], pms: [], subs: [] };
      }
      cur.lastM = e.m;
      if (e.t === "view") {
        cur.ac[1]++;
        let j = i + 1;
        while (list[j] && list[j].t === "perf") j++;
        const nx = list[j];
        cur.views.push({ menu: e.menu, min: nx && nx.m - e.m <= GAP ? nx.m - e.m : 1 });
      } else if (e.t === "cancel") {
        cur.ac[4]++;
        cur.wf[2]++;
      } else if (e.t === "act") {
        cur.ac[e.s]++;
        if (e.action === "submit_work") {
          cur.wf[0]++;
          if (e.doc) {
            submitSeen.set(e.doc, e.ts);
            // still waiting for SAP: count it at the latest submit of that document
            if (pendingDocs.has(e.doc) && lastSubmit.get(e.doc) === e.ts) cur.wf[3]++;
          }
        } else if (e.action === "complete_sap") {
          cur.wf[1]++;
          const sub = e.doc ? submitSeen.get(e.doc) ?? lastSubmit.get(e.doc) : undefined;
          if (sub !== undefined && sub <= e.ts) cur.wf[4] += (e.ts - sub) / 864e5;
        }
      }
    });
    close();
  }

  // feedback: menu from the page it was sent from
  const fbRows = feedback.filter((f) => f.app_id === FEEDBACK_APP_ID);
  const firstReply = new Map<string, string>();
  if (fbRows.length) {
    const { data } = await db.from("feedback_messages").select("feedback_id, created_at").eq("from_role", "team").order("created_at", { ascending: true });
    for (const m of data ?? []) if (!firstReply.has(m.feedback_id)) firstReply.set(m.feedback_id, m.created_at);
  }
  const fb = fbRows.map((f) => {
    const at = th(f.created_at);
    let path = "/";
    try {
      path = new URL(f.page_url || "/", "http://x").pathname;
    } catch {}
    const mi = menuOf(path);
    const fr = firstReply.get(f.id);
    return {
      date: at.slice(0, 10), time: at.slice(11, 16), user: f.user_id, type: 0, menu: mi < 0 ? 11 : mi, rating: null, message: f.message,
      status: f.status === "done" ? 2 : f.status === "in_progress" ? 1 : 0,
      responseHours: fr ? Math.round(((Date.parse(fr) - Date.parse(f.created_at)) / 36e5) * 10) / 10 : null,
    };
  });

  const today = th(new Date().toISOString()).slice(0, 10);
  return {
    profiles,
    data: {
      users: profiles.map((p) => ({ id: p.id, name: p.full_name, dept: deptOf(p.role) })),
      apps: {
        gr: {
          access: profiles.map((p) => ({ user: p.id, start: th(p.created_at).slice(0, 10), stop: p.active ? null : today })),
          sessions,
          feedback: fb,
        },
      },
    },
  };
}

/** The dashboard page: kit template + this system's CONFIG + real data. */
export async function usagePageHtml(): Promise<string> {
  const t = readFileSync(join(process.cwd(), "src", "lib", "usage-template.html"), "utf8");
  const { profiles, data } = await usageData();
  const today = th(new Date().toISOString()).slice(0, 10);
  const n = (id: string) => profiles.filter((p) => p.active && deptOf(p.role) === id).length;
  const a = t.indexOf("const ORG=");
  const b = t.indexOf("/* =====", t.indexOf("const APPS="));
  if (a < 0 || b < 0) throw new Error("usage template: CONFIG block not found");
  const config = `const ORG={name:'COMETS',asOf:'${today}'};
const RULES={workStart:'07:00',workEnd:'19:00',
  failPerDay:3,bulkDelete:10,bulkExport:20,
  silentDays:7,lostDays:30,viewOnlyMin:3};
const DEPTS=${JSON.stringify(USAGE_DEPTS.map((d) => ({ id: d.id, name: d.name, n: n(d.id) })))};
const APPS=[
 {id:'gr',name:'ชั่งน้ำหนัก',full:'COMETS GR (ระบบชั่งน้ำหนักรับสินค้า)',icon:'check',primaryDept:'wh',
  access:{wh:1,sap:1,mgmt:1},
  menus:${JSON.stringify(USAGE_MENUS)},
  actions:['เข้าสู่ระบบ','เรียกดูเอกสาร','สร้างใบรับ / บันทึกค่าชั่ง','แก้ไขข้อมูลเอกสาร','ยกเลิกเอกสาร','ถ่าย / แนบรูป','Export Excel / PDF'],
  workflow:{title:'สถานะใบรับสินค้า',steps:['ส่งงาน','ปิดงาน SAP แล้ว','ยกเลิก','รอนำเข้า SAP']},
  success:{submit:true,download:false,print:false},
  mock:{scale:1,menuWeight:[6,1.5,7,2,2,1,1.5,.3,.3,.5,.3,.3,.2],menuMinutes:[3,4,12,4,3,2,4,2,2,1,3,2,3],actionWeight:[0,6,5,1.5,.15,3,.8],searchRate:.6,printRate:0,approveDays:[0,3],errorHotspots:[],feedback:[]}}
];
`;
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return (t.slice(0, a) + config + "\n" + t.slice(b))
    .replace("<title>App Usage Dashboard</title>", "<title>การใช้งานระบบชั่งน้ำหนัก · COMETS GR</title>")
    .replace('<script id="usage-data" type="application/json"></script>', `<script id="usage-data" type="application/json">${json}</script>`);
}
