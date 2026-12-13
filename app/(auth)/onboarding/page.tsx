import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { OnboardingForm } from "./form";

export default async function OnboardingPage() {
  const p = await getProfile();
  if (!p) redirect("/login");
  if (p.onboarded) redirect(p.role === "admin" ? "/admin" : p.role === "project" ? "/project" : "/dashboard");
  return <OnboardingForm first={p.first_name} last={p.last_name} email={p.email} />;
}
