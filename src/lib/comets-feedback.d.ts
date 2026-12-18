// Types for comets-feedback.js (COMETS Feedback widget, payload comets-feedback/v1)

export type FeedbackUrgency = 'normal' | 'high' | 'urgent';
/** new = รับเรื่อง, in_progress = กำลังดำเนินการ, done = เสร็จสิ้น */
export type FeedbackStatus = 'new' | 'in_progress' | 'done';

/** หนึ่งข้อความในบทสนทนาของเรื่อง (ไม่รวมข้อความแรกที่ผู้ส่งส่งมา) */
export interface FeedbackMessage {
  id: string;                    // uuid ที่วิดเจ็ตสร้าง (ผู้ส่ง) หรือ server สร้าง (ทีม)
  from: 'user' | 'team';         // supabase: from_role
  body: string;
  at: string;                    // ISO-8601 (supabase: created_at)
  by?: string | null;            // ชื่อคนในทีมที่ตอบ (supabase: author_name)
}

/** ข้อความที่ผู้ส่งพิมพ์ต่อในหน้าต่างแชท — ส่งไปที่ adapter ของระบบ (kind: 'message') */
export interface FeedbackMessagePayload {
  schema_version: 'comets-feedback/v1';
  kind: 'message';
  id: string;
  feedback_id: string;
  app_id: string;
  app_name: string | null;
  from: 'user';
  body: string;
  user_id: string | null;
  user_name: string | null;
  user_email: string | null;
  department: string | null;
  lang: 'th' | 'en';
  created_at: string;
  widget_version: string;
}

/** หนึ่งรายการใน "ข้อเสนอแนะของฉัน" — ระบบส่งกลับมาจาก history / historyEndpoint */
export interface FeedbackHistoryItem {
  id: string;
  message: string;
  urgency?: FeedbackUrgency;
  status?: FeedbackStatus;       // ไม่ส่ง = "รับเรื่อง"
  /** ข้อความตอบกลับเดียวของ v1.6 — ถ้าไม่ส่ง messages วิดเจ็ตแสดงเป็นข้อความแรกของทีม */
  reply?: string | null;
  /** บทสนทนาต่อเรื่อง (เรียงเก่า -> ใหม่) ผู้ส่งกับทีมพิมพ์โต้ตอบกันได้ */
  messages?: FeedbackMessage[];
  created_at: string;
  user_name?: string | null;     // ชื่อที่แสดงในแถว (ไม่ส่ง = "ฉัน")
  screenshot_url?: string | null;
}

export type FeedbackAdapterName = 'console' | 'webhook' | 'gsheet' | 'supabase' | 'custom' | (string & {});
export type FeedbackAdapterFn = (payload: FeedbackPayload, config: FeedbackConfig) => unknown | Promise<unknown>;

/** สิ่งที่ระบบของคุณได้รับ — โครงมาตรฐานเดียวกันทุก adapter (ตรงกับ schema/feedback.schema.json) */
export interface FeedbackPayload {
  schema_version: 'comets-feedback/v1';
  id: string;                    // uuid
  app_id: string;
  app_name: string | null;
  app_version: string | null;
  message: string;               // ข้อความความเห็น (บังคับ)
  urgency: FeedbackUrgency;      // ความเร่งด่วน
  urgency_label: 'ปกติ' | 'ด่วน' | 'ด่วนมาก';
  screenshot: string | null;     // data:image/jpeg;base64,...
  page_url: string;
  page_title: string | null;
  user_id: string | null;
  user_name: string | null;
  user_email: string | null;
  department: string | null;
  lang: 'th' | 'en';
  user_agent: string;
  viewport: string;              // "1920x1080"
  metadata: Record<string, unknown>;
  created_at: string;            // ISO-8601
  widget_version: string;
}

/** แถวสำหรับ export: payload + คอลัมน์ที่ทีมกรอก */
export interface FeedbackReportRow extends Partial<FeedbackPayload> {
  status?: FeedbackStatus;
  reply?: string | null;
  screenshot_url?: string | null;
  /** ภาพ "หลัง — หน้าจอปัจจุบัน" ที่ทีมแนบตอนแก้เสร็จ (data URL หรือ https URL) */
  after_screenshot?: string | null;
  after_screenshot_url?: string | null;
}

export interface FeedbackReportOptions {
  appName?: string;
  /** กรองเฉพาะระบบนี้ */
  appId?: string;
  /** 'YYYY-MM-DD' หรือ ISO — ช่วงวันที่ของรายงาน */
  from?: string;
  to?: string;
  title?: string;
  issuedAt?: string;
  filename?: string;
  /** exportReport: 'print' (ค่าเริ่มต้น เปิดหน้าพิมพ์ → Save as PDF) | 'download' (.html) | 'html' (คืน string) */
  mode?: 'print' | 'download' | 'html' | 'text';
}

export interface FeedbackUser { id?: string; name?: string; email?: string; department?: string }

export interface FeedbackConfig {
  /** รหัสของระบบคุณ เช่น 'my-system' (ใช้ระบุที่มาของข้อมูลในที่เก็บของระบบเอง) */
  appId: string;
  appName?: string;
  appVersion?: string;
  /** ส่งไปที่ไหน: ชื่อ adapter, ฟังก์ชัน หรือหลายตัวพร้อมกัน */
  adapter?: FeedbackAdapterName | FeedbackAdapterFn | Array<FeedbackAdapterName | FeedbackAdapterFn>;
  /** webhook / gsheet: URL ปลายทาง */
  endpoint?: string;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  supabase?: { url: string; anonKey: string; table?: string; messagesTable?: string; accessToken?: string | (() => string | Promise<string>) };
  /** adapter 'custom': รับ payload ไปทำต่อเอง (throw หรือ return false = ส่งไม่สำเร็จ) */
  onSubmit?: (payload: FeedbackPayload) => unknown | Promise<unknown>;
  /** แชทต่อเรื่อง: ผู้ส่งพิมพ์ข้อความต่อ -> webhook POST endpoint (หรือ messageEndpoint) ด้วย kind:'message',
   *  supabase insert ตาราง feedback_messages (ต้องมี accessToken), adapter 'custom' เรียก onMessage */
  onMessage?: (message: FeedbackMessagePayload) => unknown | Promise<unknown>;
  /** webhook: URL รับข้อความต่อ (ไม่ใส่ = ใช้ endpoint เดียวกับการส่งเรื่อง) */
  messageEndpoint?: string;
  /** false = แสดงบทสนทนาอย่างเดียว ไม่มีช่องพิมพ์ */
  chat?: boolean;
  /** เช็กข้อความใหม่ของเรื่องที่เปิดอยู่ทุกกี่ ms (ค่าเริ่มต้น 8000) */
  threadInterval?: number;
  timeout?: number;
  user?: FeedbackUser | null | (() => FeedbackUser | null | Promise<FeedbackUser | null>);
  metadata?: Record<string, unknown> | (() => Record<string, unknown> | Promise<Record<string, unknown>>);
  pageUrl?: string;
  pageTitle?: string;
  lang?: 'th' | 'en';
  text?: Partial<Record<string, unknown>>;
  /** ปุ่มมาตรฐานมีแบบเดียว (AkeEgg + "Feedback") — 'pill' = แสดง (ค่าเริ่มต้น), false = ไม่มีปุ่มลอย ใช้ปุ่มของระบบเอง + data-feedback-open */
  trigger?: 'pill' | false | 'none';
  position?: 'bottom-right' | 'bottom-left';
  offset?: number;
  zIndex?: number;
  screenshot?: boolean;
  /** "ข้อเสนอแนะของฉัน": true (ค่าเริ่มต้น, เครื่องนี้ + สถานะจากระบบถ้ามี), false = ปิดปุ่มในหน้าต่าง,
   *  รายการที่ server ใส่มาให้, หรือฟังก์ชันที่คืนรายการจากระบบเอง */
  history?: boolean | FeedbackHistoryItem[] | ((ctx: { appId: string; user: FeedbackUser }) => FeedbackHistoryItem[] | Promise<FeedbackHistoryItem[]>);
  /** GET URL ที่คืน FeedbackHistoryItem[] ของผู้ใช้ปัจจุบัน (วิดเจ็ตต่อท้าย ?app_id=&user_id=) */
  historyEndpoint?: string;
  maxImageWidth?: number;
  maxImageBytes?: number;
  /** false = ไม่แสดงมาสคอตในฟอร์ม (ปุ่มมี AkeEgg เสมอ) */
  mascot?: boolean | Partial<Record<'avatar' | 'hello' | 'success' | 'error' | 'sending', string>>;
  loadFonts?: boolean;
  /** override token สี เช่น { primary: '#2f5fd0' } → --cfb-primary */
  theme?: Record<string, string>;
  /** แจ้งเตือนผู้ส่งเมื่อทีมเปลี่ยนสถานะ / ตอบกลับ (ต้องมี history / historyEndpoint / supabase.accessToken) — ค่าเริ่มต้น true */
  notify?: boolean;
  /** เช็กอัปเดตทุกกี่ ms (ค่าเริ่มต้น 60000) */
  notifyInterval?: number;
  /** เสียงเบา ๆ ตอนแจ้งเตือน (ค่าเริ่มต้น true) */
  sound?: boolean;
  open?: boolean;
  /** เริ่มแบบปุ่มย่อ (วงกลม AkeEgg) — ไม่ใส่ = จำค่าที่ผู้ใช้กด "ย่อปุ่มนี้" ไว้ต่อระบบ */
  minimized?: boolean;
  initial?: { message?: string; urgency?: FeedbackUrgency };
  view?: 'form' | 'history' | 'sending' | 'success' | 'error';
  beforeSend?: (payload: FeedbackPayload) => FeedbackPayload | false | void;
  onOpen?: () => void;
  onClose?: () => void;
  /** ผู้ใช้กด "ย่อปุ่มนี้" / "แสดงปุ่มเต็ม" */
  onMinimize?: (minimized: boolean) => void;
  onSuccess?: (payload: FeedbackPayload, results: unknown[]) => void;
  onError?: (error: Error, payload?: FeedbackPayload) => void;
}

export interface FeedbackInstance {
  el: HTMLElement;
  config: FeedbackConfig;
  open(): void;
  close(): void;
  toggle(): void;
  reset(): void;
  submit(): void;
  /** โหลด "ข้อเสนอแนะของฉัน" ใหม่ (ในหน้าต่าง / หน้าแยก) */
  refresh(): Promise<void>;
  /** ย่อปุ่มลอยเป็นวงกลม AkeEgg (false = แสดงปุ่มเต็ม) */
  minimize(on?: boolean): void;
  /** ขยายหน้าต่างให้กว้าง (false = ขนาดปกติ) */
  expand(on?: boolean): void;
  /** เช็กสถานะ / คำตอบจากทีมเดี๋ยวนี้ (เช่นหลังทีมกดบันทึกในหน้าเดียวกัน) — คืนรายการที่เปลี่ยน */
  checkUpdates(): Promise<Array<{ item: FeedbackHistoryItem; replied: boolean }>>;
  setUser(user: FeedbackConfig['user']): void;
  /** เปิดหน้าต่างแล้วเข้าบทสนทนาของเรื่องนี้เลย */
  openThread(feedbackId: string): void;
  destroy(): void;
}

/** การ์ดแจ้งเตือนมุมจอ (เหมือนมีข้อความส่งมา) */
export interface FeedbackNotifyOptions {
  title: string;
  body?: string;
  /** ป้ายเล็กหน้า sub เช่น "ด่วนมาก" / "เสร็จสิ้น" */
  label?: string;
  sub?: string;
  urgency?: FeedbackUrgency;
  status?: FeedbackStatus;
  time?: string;
  /** รูปวงกลมซ้าย (ค่าเริ่มต้น AkeEgg) — false = ไม่มีรูป */
  avatar?: string | false;
  /** ms ก่อนหายเอง (ค่าเริ่มต้น 8000, ด่วนมาก 15000) — 0 = ค้างจนกดปิด */
  duration?: number;
  sound?: boolean;
  /** 'top-right' (ค่าเริ่มต้น, ตั้งระยะด้วย --cfb-notify-top) หรือ 'bottom-right' */
  position?: 'top-right' | 'bottom-right';
  lang?: 'th' | 'en';
  onClick?: () => void;
  onClose?: () => void;
}

/** แถวที่ watchInbox อ่าน (ไม่ต้องมีภาพ) */
export interface FeedbackInboxItem {
  id: string;
  app_id?: string;
  app_name?: string | null;
  user_name?: string | null;
  department?: string | null;
  message: string;
  urgency?: FeedbackUrgency;
  status?: FeedbackStatus;
  created_at: string;
  /** ใส่ messages มาด้วย = เด้งแจ้งเตือนเมื่อผู้ส่งพิมพ์ต่อ */
  messages?: FeedbackMessage[];
  reply?: string | null;
}

/** ฝั่งทีม: มีเรื่องใหม่ = เด้งแจ้งเตือน — ใช้ในหน้าของทีมเท่านั้น */
export interface FeedbackInboxOptions {
  appId?: string;
  appName?: string;
  /** อ่านเรื่องล่าสุดเอง */
  fetch?: () => FeedbackInboxItem[] | Promise<FeedbackInboxItem[]>;
  /** หรือ GET ที่คืนเรื่องล่าสุดของทุกคน (ตรวจสิทธิ์ทีมฝั่ง server) */
  endpoint?: string;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  /** หรือ Supabase ด้วย token ของทีม (ต้องมี policy ให้ทีมอ่านได้) */
  supabase?: { url: string; anonKey: string; table?: string; messagesTable?: string; accessToken?: string | (() => string | Promise<string>) };
  /** ms ระหว่างการเช็ก (ค่าเริ่มต้น 20000, อย่างน้อย 3000) */
  interval?: number;
  /** แยกความจำ "เห็นแล้ว" ต่อหน้า (ค่าเริ่มต้น appId) */
  key?: string;
  /** แสดงสูงสุดกี่การ์ดต่อรอบ ที่เหลือรวมเป็น "มีเรื่องใหม่อีก N เรื่อง" (ค่าเริ่มต้น 3) */
  max?: number;
  sound?: boolean;
  position?: 'top-right' | 'bottom-right';
  lang?: 'th' | 'en';
  onOpen?: (item: FeedbackInboxItem) => void;
  onOpenAll?: () => void;
  onNew?: (items: FeedbackInboxItem[]) => void;
  /** ผู้ส่งพิมพ์ข้อความต่อในเรื่องที่มีอยู่แล้ว */
  onMessage?: (items: FeedbackInboxItem[]) => void;
  /** จำนวนเรื่องใหม่ที่ยังไม่ได้กดดู — ใช้ทำตัวเลขบนเมนู */
  onUnread?: (count: number) => void;
}

export interface FeedbackInboxWatcher {
  check(): Promise<FeedbackInboxItem[]>;
  markRead(id?: string): void;
  unread(): FeedbackInboxItem[];
  stop(): void;
}

/** หน้าสนทนาของเรื่องเดียวสำหรับทีม (ใช้ในกล่องความเห็น) — หน้าตาเดียวกับหน้าต่างของผู้ส่ง */
export interface FeedbackChatOptions {
  appId: string;
  /** เรื่องที่คุยอยู่ (ต้องมี id, message, created_at และ messages / reply) */
  item: FeedbackInboxItem & { screenshot_url?: string | null };
  /** 'team' (ค่าเริ่มต้น): ทีมพิมพ์ตอบผู้ส่ง */
  role?: 'team' | 'user';
  /** ผู้พิมพ์ (ใช้แสดงชื่อบนบับเบิล; ชื่อจริงที่เก็บให้ server ใช้จาก session ของตัวเอง) */
  user?: FeedbackUser;
  /** PATCH URL ของระบบ: ส่ง { id, message, message_id } — ตรวจสิทธิ์ทีมและบันทึกฝั่ง server */
  endpoint?: string;
  /** หรือส่งเอง (throw = ส่งไม่สำเร็จ) */
  send?: (m: { item: FeedbackInboxItem; id: string; body: string; from: 'team' | 'user' }) => unknown | Promise<unknown>;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  lang?: 'th' | 'en';
  theme?: Record<string, string>;
  onSent?: (m: { id: string; body: string }, item: FeedbackInboxItem) => void;
  /** ปุ่มเปลี่ยนสถานะบนหัวแชท (ทีมเท่านั้น): รับเรื่อง → [เริ่มดำเนินการ] [ปิดเรื่อง] · กำลังดำเนินการ → [ปิดเรื่อง] · เสร็จสิ้น → [เปิดเรื่องอีกครั้ง]
   *  แสดงเมื่อมี endpoint (ส่ง PATCH { id, status }) หรือ onStatus · false = ซ่อนปุ่ม */
  status?: boolean;
  /** บันทึกสถานะเอง (throw / return false = ไม่สำเร็จ) แทนการเรียก endpoint */
  onStatus?: (e: { item: FeedbackInboxItem; status: FeedbackStatus }) => unknown | Promise<unknown>;
  /** เรียกหลังเปลี่ยนสถานะสำเร็จ (ใช้รีเฟรชรายการ) */
  onStatusChanged?: (status: FeedbackStatus, item: FeedbackInboxItem) => void;
}

export interface FeedbackChat {
  el: HTMLElement;
  /** ส่งเรื่องที่โหลดใหม่เข้ามา (มีข้อความใหม่ก็ขึ้นเอง) */
  update(item: FeedbackInboxItem): void;
  focus(): void;
  destroy(): void;
}

export interface CometsFeedbackAPI {
  version: string;
  /** บทสนทนาของเรื่องเดียว มีช่องพิมพ์ตอบ — ใช้ในกล่องความเห็นของทีม */
  chat(container: HTMLElement | string, options: FeedbackChatOptions): FeedbackChat;
  /** อ่านบทสนทนาของเรื่อง (รวม reply เดิมของ v1.6 เป็นข้อความแรกของทีม) */
  threadOf(item: { messages?: FeedbackMessage[]; reply?: string | null }): FeedbackMessage[];
  /** แจ้งเตือนมุมจอแบบมีข้อความส่งมา */
  notify(options: FeedbackNotifyOptions): { el: HTMLElement; close(): void };
  /** หน้าของทีม: เฝ้ากล่องความเห็น มีเรื่องใหม่ = เด้งแจ้งเตือน */
  watchInbox(options: FeedbackInboxOptions): FeedbackInboxWatcher;
  /** ให้ปุ่มลอยของหน้าเช็กสถานะ / คำตอบจากทีมเดี๋ยวนี้ */
  checkUpdates(): Promise<Array<{ item: FeedbackHistoryItem; replied: boolean }>>;
  schema: 'comets-feedback/v1';
  /** ปุ่มลอย + ฟอร์ม (หนึ่งตัวต่อหน้า) */
  init(config: FeedbackConfig): FeedbackInstance;
  /** ฟอร์มแบบฝังในกล่องที่กำหนด */
  mount(container: HTMLElement | string, config: FeedbackConfig): FeedbackInstance;
  open(): void;
  close(): void;
  destroy(): void;
  registerAdapter(name: string, fn: FeedbackAdapterFn): void;
  /** รายงาน HTML (A4): หน้าปก สารบัญ สรุป รายละเอียดรายเรื่อง ภาพก่อน/หลัง */
  report(rows: FeedbackReportRow[], options?: FeedbackReportOptions): string;
  /** ปุ่ม Export PDF: เปิดรายงานในแท็บใหม่แล้วเปิดหน้าพิมพ์ (Save as PDF) */
  exportReport(rows: FeedbackReportRow[], options?: FeedbackReportOptions): string;
  /** ปุ่ม Export Excel: ดาวน์โหลด CSV (UTF-8 BOM) — mode 'text' คืน string */
  exportCSV(rows: FeedbackReportRow[], options?: FeedbackReportOptions): string;
  /** แสดงรายงานในกล่องบนหน้า (ดูก่อน export) */
  renderReport(container: HTMLElement | string, rows: FeedbackReportRow[], options?: FeedbackReportOptions): { el: HTMLElement; html: string; destroy(): void };
  FeedbackReport(container: HTMLElement | string, config: FeedbackReportOptions & { items: FeedbackReportRow[] }): { el: HTMLElement; html: string; destroy(): void };
  /** แชทของเรื่องเดียว (เหมือน chat()) — ใช้วาดการ์ดในเอกสาร */
  FeedbackChat(container: HTMLElement | string, options: FeedbackChatOptions): FeedbackChat;
  FeedbackButton(container: HTMLElement | string, options?: { lang?: 'th' | 'en'; onClick?: () => void; state?: 'open' | 'mini'; badge?: number }): { el: HTMLElement; destroy(): void };
  /** หน้า "ข้อเสนอแนะของฉัน" (ประวัติเรื่องที่เคยส่งอย่างเดียว ตัวกรองสถานะ + คำตอบจากทีม) สำหรับเมนู "Feedback" ของระบบ
   *  ส่งเรื่องใหม่ใช้ปุ่มลอย (init) ที่ appId เดียวกัน — ส่งเสร็จหน้านี้อัปเดตเอง */
  page(container: HTMLElement | string, config: FeedbackConfig): FeedbackInstance;
  FeedbackPanel(container: HTMLElement | string, config: FeedbackConfig): FeedbackInstance;
  FeedbackPage(container: HTMLElement | string, config: FeedbackConfig): FeedbackInstance;
  FeedbackHistory(container: HTMLElement | string, config: FeedbackConfig): FeedbackInstance;
  FeedbackStates(container: HTMLElement | string, config: Partial<FeedbackConfig> & { state?: 'sending' | 'success' | 'error' }): FeedbackInstance;
}

declare const CometsFeedback: CometsFeedbackAPI;
export default CometsFeedback;

declare global {
  interface Window {
    CometsFeedback: CometsFeedbackAPI;
    CometsFeedbackUser?: FeedbackUser;
    CometsFeedbackMeta?: Record<string, unknown>;
  }
}
