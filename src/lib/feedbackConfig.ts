import { getCurrentUserAndProfile } from "@/lib/supabase/server";

export { FEEDBACK_APP_ID, FEEDBACK_APP_NAME } from "./feedbackApp";

/** Feedback team (inbox, team chat, status, export) and the usage dashboard: Admin only. Server only. */
export async function currentAdmin(): Promise<{ id: string; name: string } | null> {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || !profile || !profile.active || profile.role !== "admin") return null;
  return { id: user.id, name: profile.full_name };
}
