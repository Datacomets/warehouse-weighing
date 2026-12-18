"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FeedbackInbox } from "@/components/FeedbackInbox";
import { Icon } from "@/components/Icon";
import { FEEDBACK_APP_ID, FEEDBACK_APP_NAME } from "@/lib/feedbackApp";

type Row = {
  id: string;
  message: string;
  urgency: string;
  status: string;
  created_at: string;
  messages?: { from: "user" | "team"; at: string }[];
  [k: string]: unknown;
};

const ENDPOINT = "/api/feedback";

function loadWidget(): Promise<any> {
  return import("@/lib/comets-feedback.js").then((mod: any) => (mod && (mod.default || mod).init ? mod.default || mod : (window as any).CometsFeedback));
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monday = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const dm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

/** Last 8 weeks (Mon–Sun, local time) — same figures as the kit's feedback_weekly view. */
function weekly(rows: Row[]) {
  const start = monday(new Date());
  const W = Array.from({ length: 8 }, (_, i) => {
    const a = new Date(start);
    a.setDate(a.getDate() - 7 * i);
    const b = new Date(a);
    b.setDate(b.getDate() + 6);
    return { a: ymd(a), b: ymd(b), n: 0, hot: 0, done: 0, open: 0, rh: [] as number[] };
  });
  for (const r of rows) {
    const d = new Date(r.created_at);
    if (isNaN(+d)) continue;
    const w = W.find((x) => x.a === ymd(monday(d)));
    if (!w) continue;
    w.n++;
    if (r.status === "done") w.done++;
    else w.open++;
    if (r.urgency === "urgent" || r.urgency === "high") w.hot++;
    const first = (r.messages || [])
      .filter((m) => m.from === "team")
      .map((m) => Date.parse(m.at))
      .filter(Number.isFinite)
      .sort((x, y) => x - y)[0];
    if (first) w.rh.push((first - +d) / 36e5);
  }
  return W;
}

export function TeamInbox({ user, initialId }: { user: { name: string }; initialId?: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${ENDPOINT}?scope=inbox&all=1&app_id=${FEEDBACK_APP_ID}`, { credentials: "same-origin" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setRows(await r.json());
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const W = useMemo(() => weekly(rows), [rows]);
  const total = W.reduce((s, w) => s + w.n, 0);
  const avg = (a: number[]) => (a.length ? (a.reduce((s, v) => s + v, 0) / a.length).toFixed(1) : "–");

  const exportCSV = async () => (await loadWidget()).exportCSV(rows, { appName: FEEDBACK_APP_NAME });
  const exportPDF = async () => (await loadWidget()).exportReport(rows, { appName: FEEDBACK_APP_NAME });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary !w-auto px-4 py-2 text-sm" onClick={exportCSV} disabled={!rows.length}>
          <Icon name="table_view" /> Export Excel (CSV)
        </button>
        <button type="button" className="btn-secondary !w-auto px-4 py-2 text-sm" onClick={exportPDF} disabled={!rows.length}>
          <Icon name="picture_as_pdf" /> Export PDF
        </button>
        {err && <span className="text-xs text-error">โหลดสรุปไม่สำเร็จ ({err})</span>}
      </div>

      <details className="card !p-0 overflow-hidden">
        <summary className="cursor-pointer px-4 py-3 font-semibold text-primary text-sm flex items-center gap-2">
          <Icon name="calendar_view_week" /> สรุปรายสัปดาห์ · 8 สัปดาห์ล่าสุด ({total.toLocaleString()} เรื่อง)
        </summary>
        <div className="overflow-x-auto px-4 pb-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-outline text-xs">
                <th className="py-2 pr-3 font-semibold">สัปดาห์ (จ.–อา.)</th>
                <th className="py-2 px-2 font-semibold text-right">เรื่องใหม่</th>
                <th className="py-2 px-2 font-semibold text-right">ด่วน / ด่วนมาก</th>
                <th className="py-2 px-2 font-semibold text-right">เสร็จสิ้นแล้ว</th>
                <th className="py-2 px-2 font-semibold text-right">ยังไม่เสร็จ</th>
                <th className="py-2 pl-2 font-semibold text-right">ตอบครั้งแรกเฉลี่ย (ชม.)</th>
              </tr>
            </thead>
            <tbody>
              {W.map((w, i) => (
                <tr key={w.a} className="border-t border-outline-variant/30">
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {dm(w.a)} – {dm(w.b)}/{w.b.slice(0, 4)}
                    {i === 0 ? " (สัปดาห์นี้)" : ""}
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums">{w.n}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{w.hot}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{w.done}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{w.open}</td>
                  <td className="py-2 pl-2 text-right tabular-nums">{avg(w.rh)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[11px] text-outline mt-2">
            นับตามวันที่ส่งเรื่อง · &quot;เสร็จสิ้นแล้ว / ยังไม่เสร็จ&quot; คือสถานะปัจจุบันของเรื่องที่ส่งเข้ามาในสัปดาห์นั้น
          </p>
        </div>
      </details>

      <FeedbackInbox appId={FEEDBACK_APP_ID} appName={FEEDBACK_APP_NAME} endpoint={ENDPOINT} user={user} initialId={initialId} />
    </div>
  );
}
