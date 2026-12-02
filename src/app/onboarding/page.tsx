import { redirect } from "next/navigation";
import OnboardingWizard from "@/components/onboarding/OnboardingWizard";
import { getInitialSessionProfile } from "@/lib/auth/server-auth";

export default async function OnboardingPage() {
  const session = await getInitialSessionProfile();

  if (!session.userId) {
    redirect("/login");
  }

  if (session.onboardingCompletedAt) {
    redirect("/");
  }

  return (
    <OnboardingWizard
      userId={session.userId}
      initialDisplayName={session.displayName || "Reader"}
      initialAvatarUrl={session.avatarUrl}
    />
  );
}
