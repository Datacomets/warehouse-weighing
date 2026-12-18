/** GET /api/usage/dashboard — the App Usage Dashboard page (HTML). Admin only. */
import { NextResponse } from "next/server";
import { currentAdmin } from "@/lib/feedbackConfig";
import { usagePageHtml } from "@/lib/usageData";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await currentAdmin())) return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  try {
    const html = await usagePageHtml();
    return new NextResponse(html, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "SAMEORIGIN" },
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "error" }, { status: 500 });
  }
}
