-- ===========================================================
-- 0014 — COMETS Feedback + การใช้งานระบบ (เมนูที่เปิด / ความเร็ว)
--
-- เพิ่มตารางใหม่เท่านั้น ไม่แตะตารางหรือข้อมูลเดิม
--   1) feedback, feedback_messages, view feedback_weekly  (จากชุด comets-feedback ไม่แก้)
--   2) usage_events  เมนูที่ผู้ใช้เปิด และเวลาที่หน้าโหลดเสร็จ (มิลลิวินาที)
--
-- รันครั้งเดียวใน Supabase → SQL Editor (รันซ้ำได้ ไม่เสียหาย)
-- ===========================================================

-- COMETS Feedback — ตาราง Supabase / Postgres (payload comets-feedback/v1)
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > Run
-- เทมเพลตนี้ติดตั้งเป็นของแต่ละระบบ: ระบบคุณมีตาราง feedback ของตัวเอง (app_id ใช้ระบุที่มาของข้อมูลเท่านั้น)

create extension if not exists pgcrypto;

create table if not exists public.feedback (
  id              uuid primary key default gen_random_uuid(),
  schema_version  text not null default 'comets-feedback/v1',
  app_id          text not null check (char_length(app_id) between 1 and 64),
  app_name        text,
  app_version     text,
  message         text not null check (char_length(message) between 1 and 5000),
  urgency         text not null default 'normal' check (urgency in ('normal', 'high', 'urgent')),  -- ปกติ / ด่วน / ด่วนมาก
  urgency_label   text,
  screenshot      text check (screenshot is null or char_length(screenshot) <= 1500000),  -- data URL (ถ้าไม่ได้แยกเก็บใน Storage)
  screenshot_url  text,                                                             -- path ใน Storage (ถ้าใช้ API route ฝั่ง server)
  page_url        text,
  page_title      text,
  user_id         text,
  user_name       text,
  user_email      text,
  department      text,
  lang            text,
  user_agent      text,
  viewport        text,
  metadata        jsonb not null default '{}'::jsonb,
  widget_version  text,
  created_at      timestamptz not null default now(),   -- เวลาฝั่งผู้ใช้
  received_at     timestamptz not null default now(),   -- เวลาที่ฐานข้อมูลรับ
  -- ส่วนติดตามงานของทีมดูแลระบบ (ผู้ใช้ทั่วไปแก้ไม่ได้)
  status          text not null default 'new' check (status in ('new', 'in_progress', 'done')),  -- รับเรื่อง / กำลังดำเนินการ / เสร็จสิ้น
  owner           text,
  note            text,       -- โน้ตภายในทีม (ผู้ส่งไม่เห็น)
  reply           text,       -- ข้อความล่าสุดที่ทีมตอบ (trigger คัดลอกจาก feedback_messages ให้เอง; แชทเต็มอยู่ใน feedback_messages)
  after_screenshot text       -- ภาพหลังแก้ที่ทีมแนบ (ใช้ในรายงาน Export หัวข้อ "หลัง — หน้าจอปัจจุบัน")
);

create index if not exists feedback_app_created_idx on public.feedback (app_id, created_at desc);
create index if not exists feedback_status_idx on public.feedback (status);
create index if not exists feedback_user_idx on public.feedback (app_id, user_id, created_at desc);
create index if not exists feedback_open_urgent_idx on public.feedback (urgency) where status in ('new', 'in_progress');

-- RLS: ใครก็ "ส่ง" ได้ (anon key ในหน้าเว็บ) แต่ "อ่าน" ไม่ได้ — ทีมดูแลอ่านผ่าน Dashboard / service role / Power BI
alter table public.feedback enable row level security;

drop policy if exists "feedback insert" on public.feedback;
create policy "feedback insert" on public.feedback
  for insert to anon, authenticated
  with check (status = 'new' and owner is null and note is null and reply is null and after_screenshot is null);

-- ประวัติ Feedback: ผู้ใช้ที่ล็อกอินด้วย Supabase Auth อ่านได้เฉพาะเรื่องของตัวเอง
-- (วิดเจ็ตอ่านเองเมื่อใส่ supabase.accessToken; ระบบที่ไม่ใช้ Supabase Auth ให้ทำ historyEndpoint ฝั่ง server แทน)
-- ใช้ได้เมื่อ user_id ที่ส่งมา = auth.uid() ของผู้ใช้
drop policy if exists "feedback read own" on public.feedback;
create policy "feedback read own" on public.feedback
  for select to authenticated
  using (user_id = auth.uid()::text);

-- ─────────────────────────────────────────────────────────────────────────────
-- แชทต่อเรื่อง (ผู้ส่ง ⇄ ทีมดูแล พิมพ์โต้ตอบกันในแต่ละเรื่อง)
-- 1 เรื่องใน feedback มีได้หลายข้อความใน feedback_messages
--   from_role = 'user'  ผู้ส่งพิมพ์ต่อ   (ส่งจากหน้าเว็บด้วย access token ของผู้ใช้ที่ล็อกอิน Supabase Auth)
--   from_role = 'team'  ทีมดูแลตอบ      (เขียนผ่าน server / service role / Dashboard เท่านั้น — ผู้ใช้ทั่วไปเขียนไม่ได้)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.feedback_messages (
  id           uuid primary key default gen_random_uuid(),
  feedback_id  uuid not null references public.feedback (id) on delete cascade,
  app_id       text not null check (char_length(app_id) between 1 and 64),
  from_role    text not null check (from_role in ('user', 'team')),
  body         text not null check (char_length(body) between 1 and 2000),
  author_id    text,
  author_name  text,
  created_at   timestamptz not null default now()
);

create index if not exists feedback_messages_thread_idx on public.feedback_messages (feedback_id, created_at);

alter table public.feedback_messages enable row level security;

-- ผู้ใช้ที่ล็อกอิน: ส่งข้อความได้เฉพาะเรื่องของตัวเอง และเป็น 'user' เท่านั้น (ปลอมเป็น 'team' ไม่ได้)
-- anon ส่งข้อความไม่ได้ — ระบบที่ไม่ใช้ Supabase Auth ให้ส่งผ่าน server route (adapter 'webhook') แทน
drop policy if exists "feedback_messages insert own" on public.feedback_messages;
create policy "feedback_messages insert own" on public.feedback_messages
  for insert to authenticated
  with check (
    from_role = 'user'
    and author_id = auth.uid()::text
    and exists (select 1 from public.feedback f where f.id = feedback_id and f.user_id = auth.uid()::text)
  );

-- ผู้ใช้อ่านบทสนทนาของเรื่องตัวเองเท่านั้น
drop policy if exists "feedback_messages read own" on public.feedback_messages;
create policy "feedback_messages read own" on public.feedback_messages
  for select to authenticated
  using (exists (select 1 from public.feedback f where f.id = feedback_id and f.user_id = auth.uid()::text));

-- ก่อน insert: บังคับ app_id ให้ตรงกับเรื่องต้นทาง (กันส่งมาปนระบบอื่น)
create or replace function public.feedback_messages_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select f.app_id into new.app_id from public.feedback f where f.id = new.feedback_id;
  if new.app_id is null then raise exception 'feedback not found'; end if;
  return new;
end $$;

-- หลัง insert: คงกติกาสถานะไว้ในฐานข้อมูล (ผู้ใช้ไม่มีสิทธิ์ update feedback จึงต้องเป็น security definer)
--   ทีมตอบ        -> คอลัมน์ reply = ข้อความล่าสุดของทีม, ถ้าเรื่องยัง 'new' เลื่อนเป็น 'in_progress' เอง
--   ผู้ส่งพิมพ์ต่อ -> ถ้าเรื่องเป็น 'done' เปิดกลับเป็น 'new' (รับเรื่อง) ให้ทีมเห็นว่ามีคำถามใหม่
create or replace function public.feedback_messages_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.from_role = 'team' then
    update public.feedback
       set reply  = new.body,
           status = case when status = 'new' then 'in_progress' else status end
     where id = new.feedback_id;
  else
    update public.feedback
       set status = case when status = 'done' then 'new' else status end
     where id = new.feedback_id;
  end if;
  return new;
end $$;

drop trigger if exists feedback_messages_bi on public.feedback_messages;
create trigger feedback_messages_bi before insert on public.feedback_messages
  for each row execute function public.feedback_messages_before_insert();

drop trigger if exists feedback_messages_ai on public.feedback_messages;
create trigger feedback_messages_ai after insert on public.feedback_messages
  for each row execute function public.feedback_messages_after_insert();

-- ทีมตอบจาก SQL Editor / server (service role) ตัวอย่าง:
--   insert into public.feedback_messages (feedback_id, from_role, body, author_name)
--   values ('<id ของเรื่อง>', 'team', 'รับทราบครับ กำลังแก้ไข', 'Data Team');

-- สรุปรายสัปดาห์ของระบบนี้ — ต่อ Power BI ได้ทันที
create or replace view public.feedback_weekly
with (security_invoker = true) as
select
  date_trunc('week', created_at)::date                 as week_start,
  count(*)                                             as total,
  count(*) filter (where status = 'new')               as not_triaged,
  count(*) filter (where urgency = 'urgent' and status in ('new', 'in_progress')) as urgent_open,
  count(*) filter (where urgency = 'high' and status in ('new', 'in_progress'))   as high_open,
  count(*) filter (where status = 'in_progress')       as in_progress,
  count(*) filter (where status = 'done')              as done,
  count(*) filter (where screenshot is not null or screenshot_url is not null) as with_screenshot
from public.feedback
group by 1;

-- Storage (ไม่บังคับ): ถ้าใช้ nextjs/app/api/feedback/route.ts กับ FEEDBACK_BUCKET=feedback
-- insert into storage.buckets (id, name, public) values ('feedback', 'feedback', false) on conflict do nothing;

-- ───────────────────────────────────────────────────────────
-- 2) usage_events — บันทึกจาก /api/usage ฝั่ง server เท่านั้น (service role)
--    kind: 'view' = เปิดเมนู, 'perf' = เวลาที่หน้าโหลดเสร็จ (ms)
--    menu: ลำดับเมนูของหน้า "การใช้งาน" (0–12) ดู src/lib/usageMenus.ts
-- ───────────────────────────────────────────────────────────
create table if not exists public.usage_events (
  id       bigserial primary key,
  at       timestamptz not null default now(),
  user_id  uuid not null references public.profiles(id) on delete cascade,
  kind     text not null check (kind in ('view', 'perf')),
  menu     smallint not null check (menu between 0 and 30),
  ms       integer check (ms is null or ms between 0 and 600000)
);
create index if not exists usage_events_at_idx on public.usage_events (at);
create index if not exists usage_events_user_idx on public.usage_events (user_id, at);
alter table public.usage_events enable row level security;
-- ไม่มี policy → ผู้ใช้อ่าน/เขียนตรงไม่ได้ ใช้ผ่าน server (service role) เท่านั้น
