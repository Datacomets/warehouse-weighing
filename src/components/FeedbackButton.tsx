'use client';
/**
 * COMETS Feedback สำหรับ React / Next.js
 *
 * ติดตั้ง
 *   1) คัดลอก comets-feedback.js และ comets-feedback.d.ts ไปไว้ที่ src/lib/
 *   2) คัดลอกไฟล์นี้ไปไว้ที่ src/components/FeedbackButton.tsx
 *   3) วางไว้ใน layout หลักครั้งเดียว:
 *        <FeedbackButton appId="my-system" appName="ระบบของฉัน" adapter="webhook" endpoint="/api/feedback" user={currentUser} />
 *
 * หน้า "ข้อเสนอแนะของฉัน" (เมนู /feedback — ประวัติเรื่องที่เคยส่งอย่างเดียว ส่งเรื่องใหม่ใช้ <FeedbackButton />):
 *        <FeedbackPage appId="my-system" adapter="webhook" endpoint="/api/feedback" historyEndpoint="/api/feedback" user={currentUser} />
 *
 * ฟอร์มอย่างเดียวแบบฝังในกล่อง:
 *        <FeedbackForm appId="my-system" adapter="webhook" endpoint="/api/feedback" />
 *
 * แชทต่อเรื่อง: ผู้ส่งกดเรื่องใน "ข้อเสนอแนะของฉัน" แล้วพิมพ์โต้ตอบกับทีมได้ (adapter 'webhook' ส่งข้อความต่อไปที่ endpoint เดียวกัน)
 * ฝั่งทีมใช้ <FeedbackChat item={...} endpoint="/api/feedback" /> ในกล่องความเห็นใต้เมนู "ผู้ดูแลระบบ"
 */
import { useEffect, useRef } from 'react';
import type { CometsFeedbackAPI, FeedbackConfig, FeedbackInstance, FeedbackInboxOptions, FeedbackInboxWatcher, FeedbackChatOptions, FeedbackChat as FeedbackChatHandle } from '../lib/comets-feedback';

export type FeedbackButtonProps = FeedbackConfig;

function configKey(p: FeedbackConfig) {
  return JSON.stringify([
    p.appId, p.appName, p.appVersion, p.lang, p.trigger, p.position, p.screenshot,
    typeof p.adapter === 'function' ? 'fn' : p.adapter, p.endpoint, p.supabase?.url, p.supabase?.table,
    typeof p.mascot === 'object' ? 'custom' : p.mascot,
  ]);
}

function loadWidget(): Promise<CometsFeedbackAPI> {
  return import('../lib/comets-feedback.js').then(
    (mod: any) => (mod && (mod.default || mod).init ? mod.default || mod : window.CometsFeedback),
  );
}

/** ห่อ callback ให้เรียกค่าล่าสุดเสมอ ไม่ต้องสร้างวิดเจ็ตใหม่ทุกครั้งที่ props เปลี่ยน */
function liveConfig(ref: { current: FeedbackConfig }): FeedbackConfig {
  const p = ref.current;
  return {
    ...p,
    user: () => {
      const u = ref.current.user;
      return typeof u === 'function' ? u() : u ?? null;
    },
    metadata: () => {
      const m = ref.current.metadata;
      return typeof m === 'function' ? m() : m ?? {};
    },
    onSubmit: p.onSubmit ? (payload) => ref.current.onSubmit!(payload) : undefined,
    beforeSend: p.beforeSend ? (payload) => ref.current.beforeSend!(payload) : undefined,
    onSuccess: (payload, results) => ref.current.onSuccess?.(payload, results),
    onError: (error, payload) => ref.current.onError?.(error, payload),
    onOpen: () => ref.current.onOpen?.(),
    onClose: () => ref.current.onClose?.(),
  };
}

/** ปุ่มลอยมุมจอ + ฟอร์ม feedback (วางครั้งเดียวต่อแอป) */
export function FeedbackButton(props: FeedbackButtonProps) {
  const latest = useRef(props);
  latest.current = props;
  const key = configKey(props);

  useEffect(() => {
    let inst: FeedbackInstance | undefined;
    let cancelled = false;
    loadWidget().then((CF) => {
      if (!cancelled) inst = CF.init(liveConfig(latest));
    });
    return () => {
      cancelled = true;
      inst?.destroy();
    };
  }, [key]);

  return null;
}

/** ฟอร์ม feedback แบบฝังในหน้า */
export function FeedbackForm(props: FeedbackConfig & { className?: string }) {
  const latest = useRef<FeedbackConfig>(props);
  latest.current = props;
  const box = useRef<HTMLDivElement>(null);
  const key = configKey(props);

  useEffect(() => {
    let inst: FeedbackInstance | undefined;
    let cancelled = false;
    loadWidget().then((CF) => {
      if (!cancelled && box.current) inst = CF.mount(box.current, liveConfig(latest));
    });
    return () => {
      cancelled = true;
      inst?.destroy();
    };
  }, [key]);

  return <div ref={box} className={props.className} />;
}

/** หน้า "ข้อเสนอแนะของฉัน": เรื่องที่ผู้ใช้เคยส่ง + ตัวกรองสถานะ + คำตอบจากทีม (ไม่มีฟอร์ม) */
export function FeedbackPage(props: FeedbackConfig & { className?: string }) {
  const latest = useRef<FeedbackConfig>(props);
  latest.current = props;
  const box = useRef<HTMLDivElement>(null);
  const key = configKey(props) + String(props.historyEndpoint);

  useEffect(() => {
    let inst: FeedbackInstance | undefined;
    let cancelled = false;
    loadWidget().then((CF) => {
      if (!cancelled && box.current) inst = CF.page(box.current, liveConfig(latest));
    });
    return () => {
      cancelled = true;
      inst?.destroy();
    };
  }, [key]);

  return <div ref={box} className={props.className} />;
}

/**
 * หน้าของทีมดูแล: มีเรื่องใหม่ = เด้งแจ้งเตือนมุมขวาบน (ไม่ render อะไรเอง)
 *   <FeedbackInboxNotifier appId="my-system" endpoint="/api/feedback?scope=inbox" onOpen={(r) => router.push(`/admin/feedback/${r.id}`)} />
 * ผู้ส่งไม่ต้องใส่อะไร: <FeedbackButton historyEndpoint=... /> แจ้งเตือนเมื่อทีมเปลี่ยนสถานะ / ตอบกลับให้เอง
 */
export function FeedbackInboxNotifier(props: FeedbackInboxOptions) {
  const latest = useRef<FeedbackInboxOptions>(props);
  latest.current = props;
  useEffect(() => {
    let w: FeedbackInboxWatcher | undefined;
    let cancelled = false;
    loadWidget().then((CF) => {
      if (cancelled) return;
      w = CF.watchInbox({
        ...latest.current,
        fetch: latest.current.fetch ? () => latest.current.fetch!() : undefined,
        onOpen: (item) => latest.current.onOpen?.(item),
        onOpenAll: () => latest.current.onOpenAll?.(),
        onUnread: (n) => latest.current.onUnread?.(n),
        onNew: (items) => latest.current.onNew?.(items),
        onMessage: (items) => latest.current.onMessage?.(items),
      });
    });
    return () => {
      cancelled = true;
      w?.stop();
    };
  }, [props.appId, props.endpoint, props.interval]);
  return null;
}

/**
 * ฝั่งทีมดูแล: แชทของเรื่องเดียว มีช่องพิมพ์ตอบผู้ส่ง (หน้าตาเดียวกับหน้าต่างของผู้ส่ง)
 *   <FeedbackChat appId="my-system" item={row} user={{ name: me.name }} endpoint="/api/feedback" />
 * endpoint = PATCH { id, message, message_id } ที่ตรวจสิทธิ์ทีมฝั่ง server — ส่ง item ใหม่เข้ามา (เช่นหลังโหลดซ้ำ) ข้อความใหม่ก็ขึ้นเอง
 */
export function FeedbackChat(props: FeedbackChatOptions & { className?: string }) {
  const latest = useRef(props);
  latest.current = props;
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<FeedbackChatHandle | null>(null);
  const id = props.item?.id;

  useEffect(() => {
    let cancelled = false;
    loadWidget().then((CF) => {
      if (cancelled || !box.current) return;
      handle.current = CF.chat(box.current, {
        ...latest.current,
        send: latest.current.send ? (m) => latest.current.send!(m) : undefined,
        onSent: (m, item) => latest.current.onSent?.(m, item),
        onStatus: latest.current.onStatus ? (e) => latest.current.onStatus!(e) : undefined,
        onStatusChanged: (s, item) => latest.current.onStatusChanged?.(s, item),
      });
    });
    return () => {
      cancelled = true;
      handle.current?.destroy();
      handle.current = null;
    };
  }, [props.appId, props.endpoint, id]);

  useEffect(() => {
    handle.current?.update(props.item);
  }, [props.item]);

  return <div ref={box} className={props.className} />;
}

/** เปิดฟอร์มจากปุ่มของระบบเอง เช่นในเมนู "ช่วยเหลือ" (หรือใส่ data-feedback-open ให้ปุ่มนั้น) */
export function openFeedback() {
  if (typeof window !== 'undefined') window.CometsFeedback?.open();
}

export default FeedbackButton;
