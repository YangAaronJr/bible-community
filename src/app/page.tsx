import { redirect } from "next/navigation";
import HomeClient from "@/components/home/HomeClient";
import { getInitialSessionProfile } from "@/lib/auth/server-auth";

export default async function HomePage() {
  const session = await getInitialSessionProfile();
  if (session.userId && !session.onboardingCompletedAt) {
    redirect("/onboarding");
  }
  return <HomeClient {...session} />;
}
