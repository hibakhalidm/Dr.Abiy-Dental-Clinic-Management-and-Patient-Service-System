import { redirect } from "next/navigation";
import { dashboardPath, getSessionUser } from "@/lib/auth";
import { ReceptionDashboard } from "@/components/ReceptionDashboard";

export default async function ReceptionPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "RECEPTIONIST") redirect(dashboardPath(user.role));
  return <ReceptionDashboard user={user} />;
}
