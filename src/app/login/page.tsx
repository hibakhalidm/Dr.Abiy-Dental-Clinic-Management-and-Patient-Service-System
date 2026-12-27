import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";
import { dashboardPath } from "@/lib/roles";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(dashboardPath(user.role));
  return <AuthForm mode="login" showDemoAccounts={process.env.VERCEL !== "1"} />;
}
