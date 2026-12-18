import { redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/supabase/server";
import { TopAppBar } from "@/components/TopAppBar";
import { BottomNav } from "@/components/BottomNav";
import { MyFeedback } from "./MyFeedback";
import { ROLE_DEPT_LABEL } from "@/lib/usageMenus";
import type { UserRole } from "@/lib/types";

/** "ข้อเสนอแนะของฉัน" — history of what this user sent (new feedback goes through the floating button). */
export default async function FeedbackPage() {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || !profile) redirect("/login");
  return (
    <>
      <TopAppBar title="Feedback" subtitle="ข้อเสนอแนะของฉัน" />
      <main className="mt-16 pb-40 px-4 pt-4 max-w-3xl mx-auto w-full">
        <MyFeedback user={{ id: user.id, name: profile.full_name, department: ROLE_DEPT_LABEL[profile.role as UserRole] }} />
      </main>
      <BottomNav role={profile.role} />
    </>
  );
}
