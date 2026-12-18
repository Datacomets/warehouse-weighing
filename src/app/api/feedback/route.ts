/**
 * Next.js App Router
 *   POST /api/feedback  รับ payload comets-feedback/v1 จากวิดเจ็ต (adapter: 'webhook', endpoint: '/api/feedback')
 *   GET  /api/feedback  ประวัติของผู้ใช้ที่ล็อกอินอยู่ พร้อมบทสนทนา messages[] (historyEndpoint: '/api/feedback')
 *   POST /api/feedback  { kind: 'message', feedback_id, body }  ผู้ส่งพิมพ์ต่อในหน้าต่างแชท (เฉพาะเจ้าของเรื่อง)
 *   PATCH /api/feedback  { id, status?, message?, after_screenshot? }  ทีมตอบในแชท / เปลี่ยนสถานะ (เฉพาะทีมดูแล)
 * แล้วบันทึกลง Supabase ฝั่ง server — key ไม่หลุดไปที่ browser และผูกผู้ใช้จาก session ได้
 *
 * env:
 *   SUPABASE_URL=...
 *   SUPABASE_SERVICE_ROLE_KEY=...      (ฝั่ง server เท่านั้น)
 *   FEEDBACK_TABLE=feedback            (ไม่ใส่ก็ได้)
 *   FEEDBACK_MESSAGES_TABLE=feedback_messages   (ตารางบทสนทนา — สร้างจาก backend/supabase_feedback.sql)
 *   FEEDBACK_BUCKET=feedback           (ไม่ใส่ = เก็บภาพเป็น data URL ในคอลัมน์ screenshot)
 */
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getCurrentUserAndProfile } from '@/lib/supabase/server';
import { currentAdmin, FEEDBACK_APP_ID } from '@/lib/feedbackConfig';
import { ROLE_DEPT_LABEL } from '@/lib/usageMenus';
import type { UserRole } from '@/lib/types';

// หมายเหตุ: ไม่ใส่ `export const runtime` เพราะ Node.js เป็นค่าเริ่มต้นอยู่แล้ว และ Next.js รุ่นใหม่ที่เปิด cacheComponents ไม่รับค่านี้
export const dynamic = 'force-dynamic';

const MAX_SCREENSHOT = 1_500_000; // ~1.1 MB image
const URGENCY = new Set(['normal', 'high', 'urgent']);
const URGENCY_LABEL: Record<string, string> = { normal: 'ปกติ', high: 'ด่วน', urgent: 'ด่วนมาก' };
const STATUS = new Set(['new', 'in_progress', 'done']);
const FB_TABLE = () => process.env.FEEDBACK_TABLE || 'feedback';
const MSG_TABLE = () => process.env.FEEDBACK_MESSAGES_TABLE || 'feedback_messages';

const db = () =>
  createClient(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

/** ผู้ใช้จาก session ของระบบ (Supabase Auth ผ่าน cookie) — null = ยังไม่ล็อกอินหรือถูกปิดบัญชี */
async function currentUser(): Promise<{ id: string; name: string; department: string } | null> {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || !profile || !profile.active) return null;
  return { id: user.id, name: profile.full_name, department: ROLE_DEPT_LABEL[profile.role as UserRole] ?? profile.role };
}

async function currentUserId(_req: Request): Promise<string | null> {
  return (await currentUser())?.id ?? null;
}

/** ทีมดูแล = Admin เท่านั้น */
async function isTeamMember(_req: Request): Promise<boolean> {
  return (await currentAdmin()) !== null;
}

/** ชื่อคนในทีมที่ตอบ (แสดงบนบับเบิลของทีม) — ใช้จาก session ไม่ใช้ค่าที่ browser ส่งมา */
async function teamMemberName(_req: Request): Promise<string | null> {
  return (await currentAdmin())?.name ?? null;
}

type Thread = { id: string; from: 'user' | 'team'; body: string; at: string; by: string | null };

/** บทสนทนาของเรื่องต่าง ๆ จากตาราง feedback_messages (ยังไม่มีตาราง = ไม่มีข้อความ ไม่ error) */
async function loadMessages(ids: string[]): Promise<Record<string, Thread[]>> {
  const out: Record<string, Thread[]> = {};
  if (!ids.length) return out;
  const { data, error } = await db()
    .from(MSG_TABLE())
    .select('id, feedback_id, from_role, body, author_name, created_at')
    .in('feedback_id', ids)
    .order('created_at', { ascending: true });
  if (error || !data) return out;
  for (const m of data as any[]) {
    (out[m.feedback_id] ??= []).push({
      id: m.id,
      from: m.from_role === 'team' ? 'team' : 'user',
      body: m.body,
      at: m.created_at,
      by: m.from_role === 'team' ? m.author_name : null,
    });
  }
  return out;
}

/** uuid ที่วิดเจ็ตสร้าง (crypto.randomUUID) — ค่าอื่นให้ฐานข้อมูลสร้างเอง */
function uuid(v: unknown): string | undefined {
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : undefined;
}

function str(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
}

export async function POST(req: Request) {
  let p: any;
  try {
    p = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON' }, { status: 400 });
  }

  if (p?.kind === 'message') return postMessage(req, p);

  const urgency = p?.urgency ?? 'normal';
  if (p?.schema_version !== 'comets-feedback/v1' || !str(p?.app_id, 64) || !str(p?.message, 5000) || !URGENCY.has(urgency)) {
    return NextResponse.json({ ok: false, error: 'invalid payload' }, { status: 400 });
  }
  if (typeof p.screenshot === 'string' && (p.screenshot.length > MAX_SCREENSHOT || !p.screenshot.startsWith('data:image/'))) {
    return NextResponse.json({ ok: false, error: 'screenshot too large or invalid' }, { status: 413 });
  }

  if (p.app_id !== FEEDBACK_APP_ID) return NextResponse.json({ ok: false, error: 'invalid app_id' }, { status: 400 });

  const supabase = db();

  // ใช้ผู้ใช้จาก session ฝั่ง server แทนค่าที่ browser ส่งมา เพื่อกันการปลอมชื่อ (และให้ประวัติตรงคน)
  const sessionUser = await currentUser();
  if (!sessionUser) return NextResponse.json({ ok: false, error: 'not signed in' }, { status: 401 });
  p.user_id = sessionUser.id;
  p.user_name = sessionUser.name;
  p.user_email = null;
  p.department = sessionUser.department;

  let screenshot: string | null = p.screenshot ?? null;
  let screenshotUrl: string | null = null;
  const bucket = process.env.FEEDBACK_BUCKET;
  if (bucket && screenshot) {
    const [, mime = 'image/jpeg', b64 = ''] = /^data:([^;]+);base64,(.*)$/.exec(screenshot) ?? [];
    const path = `${p.app_id}/${new Date().toISOString().slice(0, 10)}/${p.id}.jpg`;
    const { error } = await supabase.storage.from(bucket).upload(path, Buffer.from(b64, 'base64'), { contentType: mime, upsert: false });
    if (!error) {
      screenshotUrl = `${bucket}/${path}`;
      screenshot = null;
    }
  }

  const row = {
    id: uuid(p.id),
    schema_version: p.schema_version,
    app_id: str(p.app_id, 64),
    app_name: str(p.app_name, 120),
    app_version: str(p.app_version, 40),
    message: str(p.message, 5000),
    urgency,
    urgency_label: URGENCY_LABEL[urgency],
    screenshot,
    screenshot_url: screenshotUrl,
    page_url: str(p.page_url, 2000),
    page_title: str(p.page_title, 300),
    user_id: str(p.user_id, 120),
    user_name: str(p.user_name, 200),
    user_email: str(p.user_email, 200),
    department: str(p.department, 120),
    lang: str(p.lang, 8),
    user_agent: str(p.user_agent, 500),
    viewport: str(p.viewport, 20),
    metadata: p.metadata && typeof p.metadata === 'object' ? p.metadata : {},
    widget_version: str(p.widget_version, 20),
    created_at: str(p.created_at, 40) ?? new Date().toISOString(),
  };

  const { data: saved, error } = await supabase.from(FB_TABLE()).insert(row).select('id').single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: saved.id });
}

/** ผู้ส่งพิมพ์ต่อในเรื่องของตัวเอง — ตรวจเจ้าของจาก session ฝั่ง server ไม่เชื่อ user_id ที่ browser ส่งมา */
async function postMessage(req: Request, p: any) {
  const body = str(p?.body, 2000);
  const feedbackId = str(p?.feedback_id, 64);
  if (p?.schema_version !== 'comets-feedback/v1' || !body || !feedbackId) {
    return NextResponse.json({ ok: false, error: 'invalid message' }, { status: 400 });
  }
  const me = await currentUser();
  const userId = me?.id ?? null;
  if (!userId) return NextResponse.json({ ok: false, error: 'not signed in' }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(feedbackId)) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  const supabase = db();
  const { data: fb } = await supabase.from(FB_TABLE()).select('id, app_id, user_id, status').eq('id', feedbackId).maybeSingle();
  if (!fb || fb.user_id !== userId || fb.app_id !== FEEDBACK_APP_ID) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  const row = {
    id: uuid(p.id),
    feedback_id: fb.id,
    app_id: fb.app_id,
    from_role: 'user',
    body,
    author_id: userId,
    author_name: me!.name,
    created_at: str(p.created_at, 40) ?? new Date().toISOString(),
  };
  const { data: saved, error } = await supabase.from(MSG_TABLE()).insert(row).select('id').single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  // เรื่องที่เสร็จสิ้นแล้วแต่ผู้ส่งพิมพ์ต่อ = กลับไปเป็น "รับเรื่อง" ให้ทีมเห็นว่ามีเรื่องรอ
  if (fb.status === 'done') await supabase.from(FB_TABLE()).update({ status: 'new' }).eq('id', fb.id);
  return NextResponse.json({ ok: true, id: saved.id });
}

/** ทีมดูแล: ตอบในแชท (message) / เปลี่ยนสถานะ / แนบภาพหลังแก้ — ตรวจสิทธิ์ทีมฝั่ง server เสมอ */
export async function PATCH(req: Request) {
  if (!(await isTeamMember(req))) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  let p: any;
  try {
    p = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON' }, { status: 400 });
  }
  const id = uuid(p?.id);
  if (!id) return NextResponse.json({ ok: false, error: 'id required' }, { status: 400 });
  const supabase = db();
  const { data: fb } = await supabase.from(FB_TABLE()).select('id, app_id, status').eq('id', id).maybeSingle();
  if (!fb || fb.app_id !== FEEDBACK_APP_ID) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  const update: Record<string, unknown> = {};
  if (p.status !== undefined) {
    if (!STATUS.has(p.status)) return NextResponse.json({ ok: false, error: 'invalid status' }, { status: 400 });
    update.status = p.status;
  }
  if (typeof p.after_screenshot === 'string') {
    if (p.after_screenshot.length > MAX_SCREENSHOT || !p.after_screenshot.startsWith('data:image/')) {
      return NextResponse.json({ ok: false, error: 'screenshot too large or invalid' }, { status: 413 });
    }
    update.after_screenshot = p.after_screenshot;
  }
  const text = str(p.message ?? p.reply, 2000); // reply = ชื่อเดิมของ v1.6
  if (text) {
    const { error } = await supabase.from(MSG_TABLE()).insert({
      id: uuid(p.message_id),
      feedback_id: fb.id,
      app_id: fb.app_id,
      from_role: 'team',
      body: text,
      author_name: await teamMemberName(req),
    });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    update.reply = text; // คอลัมน์ reply เก็บข้อความล่าสุดของทีม (ใช้กับ Power BI / รายงาน)
    if (update.status === undefined && fb.status === 'new') update.status = 'in_progress'; // ตอบแล้ว = เริ่มดำเนินการ
  }
  if (Object.keys(update).length) {
    const { error } = await supabase.from(FB_TABLE()).update(update).eq('id', fb.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

/** ประวัติ Feedback ของผู้ใช้ที่ล็อกอินอยู่ — วิดเจ็ตเรียกด้วย ?app_id=...
 *  ?scope=inbox = ทุกเรื่องล่าสุดของระบบ สำหรับแจ้งเตือนทีม (เฉพาะทีมดูแล) */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (params.get('scope') === 'inbox') {
    if (!(await isTeamMember(req))) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
    let q = db()
      .from(FB_TABLE())
      .select('id, app_id, app_name, user_name, department, message, urgency, status, reply, created_at, screenshot_url')
      .order('created_at', { ascending: false })
      .limit(params.get('all') ? 2000 : 50); // all=1: สรุปรายสัปดาห์ / Export ของทีม
    q = q.eq('app_id', FEEDBACK_APP_ID); // หนึ่งระบบ = หนึ่ง appId
    const { data, error } = await q;
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const msgs = await loadMessages((data ?? []).map((r: any) => r.id));
    return NextResponse.json((data ?? []).map((r: any) => ({ ...r, messages: msgs[r.id] ?? [] })));
  }
  const userId = await currentUserId(req);
  if (!userId) return NextResponse.json({ ok: false, error: 'not signed in' }, { status: 401 });
  const appId = new URL(req.url).searchParams.get('app_id');
  if (appId !== FEEDBACK_APP_ID) return NextResponse.json({ ok: false, error: 'invalid app_id' }, { status: 400 });
  const { data, error } = await db()
    .from(FB_TABLE())
    .select('id, user_name, message, urgency, status, reply, created_at, screenshot_url')
    .eq('app_id', appId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const msgs = await loadMessages((data ?? []).map((r: any) => r.id));
  return NextResponse.json((data ?? []).map((r: any) => ({ ...r, messages: msgs[r.id] ?? [] })));
}
