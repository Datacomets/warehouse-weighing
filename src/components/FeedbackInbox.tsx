'use client';
/**
 * กล่องความเห็นของทีมดูแล (React / Next.js) — ใส่ไว้ใต้เมนู "ผู้ดูแลระบบ" เห็นเฉพาะทีม
 * รายการเรื่อง + แชทตอบผู้ส่ง (หน้าตาเดียวกับหน้าต่างของผู้ส่ง) + ปุ่มเปลี่ยนสถานะบนหัวแชท
 *   (รับเรื่อง → [เริ่มดำเนินการ] [ปิดเรื่อง] · กำลังดำเนินการ → [ปิดเรื่อง] · เสร็จสิ้น → [เปิดเรื่องอีกครั้ง])
 *
 *   <FeedbackInbox appId="my-system" appName="ระบบของฉัน" endpoint="/api/feedback" user={{ name: me.name }} />
 *
 * endpoint: GET ?scope=inbox&app_id=... คืนทุกเรื่องพร้อม messages[] และ PATCH { id, status?, message? }
 * (nextjs/app/api/feedback/route.ts ทำให้แล้ว และตรวจสิทธิ์ทีมฝั่ง server — คนนอกทีมได้ 403)
 * การซ่อนเมนูไม่ใช่การตรวจสิทธิ์ ให้ตรวจที่หน้านี้ (server component) และที่ route ด้วย
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedbackInboxItem, FeedbackStatus, FeedbackUser } from '../lib/comets-feedback';
import { FeedbackChat, FeedbackInboxNotifier } from './FeedbackButton';

const STATUS: Record<FeedbackStatus, string> = { new: 'รับเรื่อง', in_progress: 'กำลังดำเนินการ', done: 'เสร็จสิ้น' };
const URG: Record<string, string> = { normal: 'ปกติ', high: 'ด่วน', urgent: 'ด่วนมาก' };
const RANK: Record<string, number> = { urgent: 0, high: 1, normal: 2 };

type Row = FeedbackInboxItem & { screenshot_url?: string | null };

export function FeedbackInbox(props: { appId: string; appName?: string; endpoint: string; user?: FeedbackUser; interval?: number; initialId?: string }) {
  const { appId, endpoint } = props;
  const [rows, setRows] = useState<Row[]>([]);
  const [cur, setCur] = useState<string | null>(props.initialId ?? null);
  const [filter, setFilter] = useState<'' | FeedbackStatus>('');
  const [err, setErr] = useState('');
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await fetch(`${endpoint}?scope=inbox&app_id=${encodeURIComponent(appId)}`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error(r.status === 403 ? 'ไม่มีสิทธิ์ทีมดูแล' : `HTTP ${r.status}`);
      setRows(await r.json());
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'โหลดไม่สำเร็จ');
    } finally {
      busy.current = false;
    }
  }, [appId, endpoint]);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, props.interval ?? 8000);
    return () => clearInterval(t);
  }, [load, props.interval]);

  const shown = rows
    .filter((r) => !filter || (r.status ?? 'new') === filter)
    .sort((a, b) => Number((a.status ?? 'new') === 'done') - Number((b.status ?? 'new') === 'done') || RANK[a.urgency ?? 'normal'] - RANK[b.urgency ?? 'normal'] || String(b.created_at).localeCompare(String(a.created_at)));
  const item = rows.find((r) => r.id === cur) ?? null;

  return (
    <div className="cfbi">
      <style>{CSS}</style>
      <FeedbackInboxNotifier appId={appId} appName={props.appName} endpoint={`${endpoint}?scope=inbox`} interval={props.interval ?? 8000} onOpen={(r) => setCur(r.id)} />
      <header className="cfbi-top">
        <h1>กล่องความเห็น</h1>
        <select aria-label="สถานะ" value={filter} onChange={(e) => setFilter(e.target.value as '' | FeedbackStatus)}>
          <option value="">ทุกสถานะ</option>
          {(Object.keys(STATUS) as FeedbackStatus[]).map((k) => <option key={k} value={k}>{STATUS[k]}</option>)}
        </select>
      </header>
      {err && <p className="cfbi-err" role="alert">{err}</p>}
      <div className="cfbi-wrap">
        <div className="cfbi-list" role="list">
          {!shown.length && <p className="cfbi-empty">ยังไม่มีเรื่อง</p>}
          {shown.map((r) => {
            const s = (r.status ?? 'new') as FeedbackStatus;
            const last = r.messages?.[r.messages.length - 1];
            return (
              <button key={r.id} role="listitem" className={`cfbi-it${r.id === cur ? ' on' : ''}`} onClick={() => setCur(r.id)}>
                <b>{last?.from === 'user' && <i className="cfbi-dot" title="ผู้ส่งพิมพ์ต่อ" />}{r.user_name || 'ผู้ใช้'} <span className={`cfbi-bd ${s}`}>{STATUS[s]}</span></b>
                <span className={`u-${r.urgency}`}>{r.message}</span>
                {last && <span>{last.from === 'team' ? 'ทีม: ' : 'ผู้ส่ง: '}{last.body}</span>}
              </button>
            );
          })}
        </div>
        <div className="cfbi-pane">
          {!item ? <p className="cfbi-empty">เลือกเรื่องทางซ้ายเพื่อดูบทสนทนาและตอบผู้ส่ง</p> : (
            <>
              <div className="cfbi-hd">
                <b>{item.user_name || 'ผู้ใช้'}{item.department ? ` · ${item.department}` : ''} · {URG[item.urgency ?? 'normal']}</b>
              </div>
              <FeedbackChat appId={appId} item={item} role="team" user={props.user} endpoint={endpoint} onSent={() => setTimeout(load, 300)} onStatusChanged={() => load()} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const CSS = `
.cfbi{font:15px/1.5 Roboto,Mitr,Tahoma,sans-serif;color:#253371}.cfbi *{box-sizing:border-box}
.cfbi-top{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:16px 24px;background:#253371;color:#fff;border-radius:18px 18px 0 0}
.cfbi-top h1{margin:0;font:600 22px Mitr,sans-serif}.cfbi select{height:36px;border-radius:999px;border:1px solid #7684b5;padding:0 12px;font:inherit;background:#fff;color:#253371}
.cfbi-wrap{display:grid;grid-template-columns:minmax(260px,380px) 1fr;gap:16px;padding:16px;background:#f6f8fd;border:1px solid #dce3f5;border-top:0;border-radius:0 0 18px 18px;align-items:start}
.cfbi-list{display:grid;gap:8px;max-height:calc(100vh - 160px);overflow:auto}
.cfbi-it{display:grid;gap:2px;text-align:left;background:#fff;border:1px solid #dce3f5;border-radius:14px;padding:10px 12px;cursor:pointer;font:inherit;color:inherit}
.cfbi-it:hover{background:#eaf1ff}.cfbi-it.on{border-color:#2f5fd0;box-shadow:0 0 0 2px #2f5fd0 inset}.cfbi-it b{font:600 14px Mitr,sans-serif}
.cfbi-it span{font-size:13px;color:#4b5a8f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cfbi-it .u-urgent{color:#b42318}
.cfbi-bd{display:inline-block;padding:0 9px;border-radius:99px;font:600 11px/20px Mitr,sans-serif;background:#ffc94d;color:#253371!important}
.cfbi-bd.in_progress{background:#2f5fd0;color:#fff!important}.cfbi-bd.done{background:#1d6b45;color:#fff!important}
.cfbi-dot{display:inline-block;width:8px;height:8px;margin-right:6px;border-radius:99px;background:#b42318}
.cfbi-pane{background:#fff;border:1px solid #dce3f5;border-radius:18px;padding:16px;display:grid;gap:12px}
.cfbi-hd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}.cfbi-empty{color:#4b5a8f;padding:32px 0;text-align:center;margin:0}
.cfbi-err{margin:0;padding:8px 24px;background:#ffe2ea;color:#b42318}
@media(max-width:760px){.cfbi-wrap{grid-template-columns:1fr}.cfbi-list{max-height:260px}}
`;
