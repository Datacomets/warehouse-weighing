/**
 * POST /api/usage  { k: 'view' | 'perf', m: <menu index>, ms?: number }
 * Records which menu a signed-in user opened and how long the page took to load,
 * for the Admin "การใช้งาน" dashboard. The user always comes from the server session.
 */
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getCurrentUserAndProfile } from "@/lib/supabase/server";
import { USAGE_MENUS } from "@/lib/usageMenus";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let b: any;
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const kind = b?.k;
  const menu = Number(b?.m);
  const ms = b?.ms == null ? null : Math.round(Number(b.ms));
  if ((kind !== "view" && kind !== "perf") || !Number.isInteger(menu) || menu < 0 || menu >= USAGE_MENUS.length) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (kind === "perf" && !(ms !== null && ms >= 0 && ms <= 600000)) return NextResponse.json({ ok: false }, { status: 400 });

  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || !profile?.active) return NextResponse.json({ ok: false }, { status: 401 });

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const { error } = await db.from("usage_events").insert({ user_id: user.id, kind, menu, ms: kind === "perf" ? ms : null });
  // usage tracking must never disturb the user: a missing table (migration not run yet) is ignored
  return NextResponse.json({ ok: !error });
}
