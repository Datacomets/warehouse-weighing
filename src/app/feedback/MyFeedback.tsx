"use client";
import { FeedbackPage } from "@/components/FeedbackButton";
import { FEEDBACK_APP_ID, FEEDBACK_APP_NAME } from "@/lib/feedbackApp";

export function MyFeedback({ user }: { user: { id: string; name: string; department: string } }) {
  return (
    <FeedbackPage
      appId={FEEDBACK_APP_ID}
      appName={FEEDBACK_APP_NAME}
      adapter="webhook"
      endpoint="/api/feedback"
      historyEndpoint="/api/feedback"
      user={user}
    />
  );
}
