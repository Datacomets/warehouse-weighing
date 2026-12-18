import { notFound } from "next/navigation";
import { currentAdmin } from "@/lib/feedbackConfig";
import { TopAppBar } from "@/components/TopAppBar";
import { BottomNav } from "@/components/BottomNav";
import { TeamInbox } from "./TeamInbox";

/** กล่องความเห็นของทีม (ใต้ "ผู้ดูแลระบบ") — Admin only, checked here and in /api/feedback. */
export default async function AdminFeedbackPage({ searchParams }: { searchParams: { id?: string } }) {
  const me = await currentAdmin();
  if (!me) notFound();
  return (
    <>
      <TopAppBar title="กล่องความเห็น" subtitle="ผู้ดูแลระบบ · Feedback จากผู้ใช้" />
      <main className="mt-16 pb-40 px-4 pt-4 max-w-6xl mx-auto w-full">
        <TeamInbox user={{ name: me.name }} initialId={searchParams.id} />
      </main>
      <BottomNav role="admin" />
    </>
  );
}
