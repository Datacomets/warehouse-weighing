import { notFound } from "next/navigation";
import { currentAdmin } from "@/lib/feedbackConfig";
import { TopAppBar } from "@/components/TopAppBar";
import { BottomNav } from "@/components/BottomNav";

/** การใช้งานระบบ (ใต้ "ผู้ดูแลระบบ") — Admin only, checked here and in /api/usage/dashboard. */
export default async function UsagePage() {
  if (!(await currentAdmin())) notFound();
  return (
    <>
      <TopAppBar title="การใช้งานระบบ" subtitle="ผู้ดูแลระบบ · ใครใช้ ใช้เมนูไหน เร็วแค่ไหน" />
      <main className="mt-16 pb-24">
        <iframe
          src="/api/usage/dashboard"
          title="การใช้งานระบบชั่งน้ำหนัก"
          className="w-full border-0 block"
          style={{ height: "calc(100vh - 4rem - 5rem)" }}
        />
      </main>
      <BottomNav role="admin" />
    </>
  );
}
