import type { Metadata } from "next";
import { getDict } from "@/lib/i18n/server";
import { SignupForm } from "./signup-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getDict();
  return { title: t.auth.signupTitle };
}

export default function SignupPage() {
  return <SignupForm />;
}
